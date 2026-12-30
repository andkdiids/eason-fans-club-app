import type { DirectPostShare } from '@/src/types/directMessages'
import type { ConversationThread } from './store'

const unavailable: DirectPostShare = { available: false }

/** Only the viewer-authorized server projection is displayable. Never decode the
 * persisted snapshot, message body, or URL into an actionable post preview. */
export function parseDirectPostShare(value: unknown): DirectPostShare {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return unavailable
  const row = value as Record<string, unknown>
  const string = (v: unknown, limit: number) => typeof v === 'string' ? v.trim().slice(0, limit) : ''
  if (row.available !== true || typeof row.postId !== 'string' || !/^[a-zA-Z0-9_-]{1,191}$/.test(row.postId)) return unavailable
  const title = string(row.title, 120)
  if (!title) return unavailable
  const image = string(row.imageUrl, 1000)
  return {
    available: true,
    postId: row.postId,
    title,
    summary: string(row.summary, 180),
    authorName: string(row.authorName, 80),
    boardName: string(row.boardName, 80),
    imageUrl: image || null,
  }
}

/** Preserve the shell from frame one; empty is only a confirmed empty response. */
export function directThreadPresentation(thread: ConversationThread, accountReady: boolean): 'loading' | 'messages' | 'error' | 'empty' {
  if (!accountReady) return 'loading'
  if (thread.items.length) return 'messages'
  if (thread.error && !thread.loading) return 'error'
  return thread.loaded ? 'empty' : 'loading'
}
