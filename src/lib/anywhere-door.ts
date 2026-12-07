export type DoorMedia = { id: string; type: 'IMAGE' | 'VIDEO'; url: string; thumbnailUrl: string | null; width: number | null; height: number | null }
export type DoorReply = { id: string; content: string; createdAt: string; author: { id: string; nickname: string }; canDelete: boolean }
export type DoorComment = DoorReply & { replies: DoorReply[]; replyCount: number; repliesNextCursor: string | null }
export type DoorPost = { id: string; authorUsername: string; authorAvatarUrl: string | null; caption: string | null; publishedAt: string; media: DoorMedia[]; mediaType: string; likeCount: number; commentCount: number; viewerLiked: boolean; commentsPreview?: DoorComment[]; commentsPreviewNextCursor?: string | null }
export type DoorDetail = DoorPost & { comments: DoorComment[]; commentsNextCursor: string | null; focusComment?: DoorComment | null }
export type DoorPage = { items: DoorPost[]; nextCursor: string | null }
export type CommentPage = { comments: DoorComment[]; nextCursor: string | null; replyCount: number | null }

/** Only ECFC-localized resources. Never follow a provider URL on the phone. */
export function doorMediaUrl(value: string | null | undefined, base: string | null) {
  if (!value || !base) return null
  try {
    const url = new URL(value, base)
    const origin = new URL(base).origin
    if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) return null
    return url.origin === origin || url.origin === 'https://media.ecfc.fans' ? url.toString() : null
  } catch { return null }
}

export function mergeDoorItems<T extends { id: string }>(current: readonly T[], next: readonly T[]): T[] {
  const values = new Map(current.map(item => [item.id, item]))
  for (const item of next) values.set(item.id, item)
  return [...values.values()]
}

export function doorCommentLengthIsExact() {
  return typeof Intl.Segmenter === 'function'
}

export function doorCommentLength(value: string) {
  const content = value.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '').replace(/javascript:/gi, '').trim()
  // Hermes may not implement Segmenter. Code-point count is display-only in
  // that case; the server still enforces the exact grapheme limit.
  return doorCommentLengthIsExact() ? [...new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(content)].length : Array.from(content).length
}

export function doorLink(id: string) {
  return 'https://ecfc.fans/anywhere-door/' + encodeURIComponent(id)
}

function record(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value) }
function invalid(): never { throw Error('随意门返回数据不完整，请稍后重试') }
function cursor(value: unknown) { return value === null || typeof value === 'string' }
function validReply(value: unknown): boolean {
  return record(value) && typeof value.id === 'string' && typeof value.content === 'string' && typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt)) && typeof value.canDelete === 'boolean' && record(value.author) && typeof value.author.id === 'string' && typeof value.author.nickname === 'string'
}
function validComment(value: unknown): boolean {
  return validReply(value) && record(value) && Array.isArray(value.replies) && value.replies.every(validReply) && typeof value.replyCount === 'number' && value.replyCount >= 0 && (value.repliesNextCursor === undefined || cursor(value.repliesNextCursor))
}
function validPost(value: unknown): boolean {
  const dimension = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0)
  return record(value) && typeof value.id === 'string' && typeof value.authorUsername === 'string' && typeof value.publishedAt === 'string' && Number.isFinite(Date.parse(value.publishedAt)) && (value.caption === null || typeof value.caption === 'string') && (value.authorAvatarUrl === null || typeof value.authorAvatarUrl === 'string') && typeof value.viewerLiked === 'boolean' && typeof value.likeCount === 'number' && Number.isSafeInteger(value.likeCount) && value.likeCount >= 0 && typeof value.commentCount === 'number' && Number.isSafeInteger(value.commentCount) && value.commentCount >= 0 && Array.isArray(value.media) && value.media.every(m => record(m) && typeof m.id === 'string' && ['IMAGE','VIDEO'].includes(String(m.type)) && typeof m.url === 'string' && (m.thumbnailUrl === null || typeof m.thumbnailUrl === 'string') && dimension(m.width) && dimension(m.height))
}
export function parseDoorPage(value: unknown): DoorPage {
  if (!record(value) || !Array.isArray(value.items) || !value.items.every(p => validPost(p) && record(p) && (p.commentsPreview === undefined || (Array.isArray(p.commentsPreview) && p.commentsPreview.length <= 3 && p.commentsPreview.every(validComment) && cursor(p.commentsPreviewNextCursor)))) || !cursor(value.nextCursor)) invalid()
  return value as unknown as DoorPage
}
export function parseDoorDetail(value: unknown): DoorDetail {
  if (!record(value) || !validPost(value.post) || !record(value.post) || !Array.isArray(value.post.comments) || !value.post.comments.every(validComment) || !cursor(value.post.commentsNextCursor) || (value.post.focusComment != null && !validComment(value.post.focusComment))) invalid()
  return value.post as unknown as DoorDetail
}
export function parseDoorComments(value: unknown): CommentPage {
  if (!record(value) || !Array.isArray(value.comments) || !value.comments.every(validComment) || !cursor(value.nextCursor)) invalid()
  return value as unknown as CommentPage
}
