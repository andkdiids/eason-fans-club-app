import { mergeDoorItems, type CommentPage, type DoorComment, type DoorDetail, type DoorPage, type DoorPost } from './anywhere-door'

export type DoorApi = {
  feed: (cursor?: string | null) => Promise<DoorPage>
  detail: (id: string, focus?: string) => Promise<DoorDetail>
  comments: (id: string, cursor?: string | null, parentId?: string) => Promise<CommentPage>
  like: (id: string, liked: boolean) => Promise<{ liked: boolean; likeCount: number }>
  comment: (userId: string, id: string, content: string, parentId?: string) => Promise<unknown>
  remove: (id: string) => Promise<unknown>
}
type State = { items: DoorPost[]; nextCursor: string | null; details: Record<string, DoorDetail>; busy: Record<string, boolean>; errors: Record<string, string>; loaded: boolean }
const commentOrder = <T extends { id: string; createdAt: string }>(current: readonly T[], next: readonly T[]) => mergeDoorItems(current, next).sort((a,b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
export class AnywhereDoorStore {
  private state: State = { items: [], nextCursor: null, details: {}, busy: {}, errors: {}, loaded: false }
  private listeners = new Set<() => void>()
  private active = true
  private feedVersion = 0
  private revisions: Record<string, number> = {}
  constructor(private api: DoorApi, private userId: string) {}
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  snapshot = () => this.state
  dispose() { this.active = false; this.listeners.clear() }
  activate() { this.active = true }
  private update(partial: Partial<State>) { if (!this.active) return; this.state = { ...this.state, ...partial }; for (const fn of this.listeners) fn() }
  private async run(key: string, work: () => Promise<void>) {
    if (!this.active || this.state.busy[key]) return
    this.update({ busy: { ...this.state.busy, [key]: true }, errors: { ...this.state.errors, [key]: '' } })
    try { await work() } catch (e) {
      const status = typeof e === 'object' && e !== null && 'status' in e ? Number(e.status) : 0
      const code = typeof e === 'object' && e !== null && 'code' in e ? String(e.code) : ''
      if ([401, 403].includes(status) || code === 'FEATURE_DISABLED') this.update({ items: [], details: {}, loaded: false })
      if (status === 404 && key.startsWith('detail:')) { const id = key.slice(7); const details = { ...this.state.details }; delete details[id]; this.update({ details, items: this.state.items.filter(item => item.id !== id) }) }
      this.update({ errors: { ...this.state.errors, [key]: e instanceof Error ? e.message : '网络连接异常，请重试' } })
    } finally { this.update({ busy: { ...this.state.busy, [key]: false } }) }
  }
  private async mutate(key: string, id: string, work: () => Promise<void>) {
    const writeKey = 'write:' + id
    if (!this.active || this.state.busy[writeKey]) return
    this.update({ busy: { ...this.state.busy, [writeKey]: true } })
    try { await this.run(key, work) }
    finally { this.update({ busy: { ...this.state.busy, [writeKey]: false } }) }
  }
  feed(refresh = false) {
    if (this.state.busy[refresh ? 'refresh' : 'feed']) return Promise.resolve()
    const cursor = refresh ? null : this.state.nextCursor
    if (!refresh && this.state.loaded && !cursor) return Promise.resolve()
    const version = refresh ? ++this.feedVersion : this.feedVersion
    const revisions = { ...this.revisions }
    return this.run(refresh ? 'refresh' : 'feed', async () => {
      const page = await this.api.feed(cursor)
      if (version !== this.feedVersion) return
      const items = page.items.map(item => (revisions[item.id] || 0) !== (this.revisions[item.id] || 0) ? this.state.items.find(old => old.id === item.id) || this.state.details[item.id] || item : item)
      const details = { ...this.state.details }
      for (const item of items) if (item.commentsPreview && (!details[item.id] || (revisions[item.id] || 0) === (this.revisions[item.id] || 0))) details[item.id] = { ...item, comments: item.commentsPreview, commentsNextCursor: item.commentsPreviewNextCursor || null }
      this.update({ details, items: refresh ? mergeDoorItems([], items) : mergeDoorItems(this.state.items, items), nextCursor: page.nextCursor, loaded: true })
    })
  }
  detail(id: string, focus?: string) { return this.run('detail:' + id, async () => {
    const revision = this.revisions[id] || 0
    let detail = await this.api.detail(id, focus)
    if (revision !== (this.revisions[id] || 0)) {
      if (this.state.details[id]) return
      const current = this.state.items.find(item => item.id === id)
      if (current) detail = { ...detail, viewerLiked: current.viewerLiked, likeCount: current.likeCount, commentCount: current.commentCount }
    }
    if (detail.focusComment) {
      const focused = detail.focusComment
      const root = detail.comments.find(c => c.id === focused.id)
      detail.comments = commentOrder(detail.comments, [{ ...focused, replies: commentOrder(root?.replies || [], focused.replies) }])
    }
    this.update({ details: { ...this.state.details, [id]: detail }, items: this.state.items.map(item => item.id === id ? detail : item) })
  }) }
  private patch(id: string, patch: Partial<DoorDetail>) {
    this.revisions[id] = (this.revisions[id] || 0) + 1
    const current = this.state.details[id]
    const nextDetail = current ? { ...current, ...patch } : patch.id === id && Array.isArray(patch.comments) ? patch as DoorDetail : null
    this.update({ items: this.state.items.map(item => item.id === id ? { ...item, ...patch } : item), details: nextDetail ? { ...this.state.details, [id]: nextDetail } : this.state.details })
  }
  like(id: string) { return this.mutate('like:' + id, id, async () => {
    const post = this.state.details[id] || this.state.items.find(item => item.id === id)
    if (!post) return
    const before = { viewerLiked: post.viewerLiked, likeCount: post.likeCount }
    this.patch(id, { viewerLiked: !before.viewerLiked, likeCount: Math.max(0, before.likeCount + (before.viewerLiked ? -1 : 1)) })
    try {
      const result = await this.api.like(id, !before.viewerLiked)
      this.patch(id, { viewerLiked: result.liked, likeCount: result.likeCount })
    } catch (error) {
      this.patch(id, before)
      // A response can be lost after commit. Reconcile the actual target state;
      // retain the original failure if the read is also unavailable.
      try {
        const actual = await this.api.detail(id)
        if (this.active) this.patch(id, actual)
        // Confirmed target state resolves a lost acknowledgement. Do not offer
        // a toggle retry that would accidentally reverse the committed intent.
        if (actual.viewerLiked === !before.viewerLiked) return
      } catch {}
      throw error
    }
  }) }
  comments(id: string, parentId?: string) { return this.run('comments:' + (parentId || id), async () => {
    const revision = this.revisions[id] || 0
    const detail = this.state.details[id]
    if (!detail) return
    const parent = parentId ? detail.comments.find(c => c.id === parentId) : null
    const page = await this.api.comments(id, parent ? parent.repliesNextCursor : detail.commentsNextCursor, parentId)
    if (revision !== (this.revisions[id] || 0)) return
    const latest = this.state.details[id]
    if (!latest) return
    if (parentId) this.patch(id, { comments: latest.comments.map(c => c.id !== parentId ? c : { ...c, replies: commentOrder(c.replies, page.comments), replyCount: page.replyCount ?? c.replyCount, repliesNextCursor: page.nextCursor }) })
    else this.patch(id, { comments: commentOrder(latest.comments, page.comments), commentsNextCursor: page.nextCursor })
  }) }
  submit(id: string, content: string, parentId?: string, done?: () => void) { return this.mutate('submit:' + id, id, async () => {
    await this.api.comment(this.userId, id, content, parentId)
    if (!this.active) return
    this.revisions[id] = (this.revisions[id] || 0) + 1
    // Commit acknowledgement clears the composer even if the follow-up GET
    // fails. A read failure must never offer a second create of committed text.
    done?.()
    // Keep page count/list authoritative, including replies that were not loaded.
    const detail = await this.api.detail(id)
    this.patch(id, detail)
    if (parentId) {
      const page = await this.api.comments(id, null, parentId)
      this.patch(id, { comments: detail.comments.map(c => c.id === parentId ? { ...c, replies: page.comments, replyCount: page.replyCount ?? c.replyCount, repliesNextCursor: page.nextCursor } : c) })
    }
  }) }
  remove(id: string, commentId: string) { return this.mutate('delete:' + commentId, id, async () => {
    await this.api.remove(commentId)
    // Invalidate immediately so removed comments cannot remain in another page.
    const detail = this.state.details[id]
    if (detail) this.patch(id, { comments: detail.comments.filter(c => c.id !== commentId).map(c => ({ ...c, replies: c.replies.filter(r => r.id !== commentId) })) as DoorComment[] })
    const fresh = await this.api.detail(id)
    this.patch(id, fresh)
  }) }
}
