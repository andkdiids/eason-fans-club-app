import type { PostSummary } from '@/src/types/post'

export type PostMutationEvent =
  | { type: 'deleted'; postId: string }
  | { type: 'updated'; postId: string; patch: Partial<Pick<PostSummary, 'title' | 'content' | 'contentPreview' | 'replyCount' | 'isPinned' | 'isFeatured' | 'profilePinnedAt'>> }

type Listener = (event: PostMutationEvent) => void

const listeners = new Set<Listener>()

export function subscribePostMutations(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function publishPostMutation(event: PostMutationEvent): void {
  for (const listener of [...listeners]) listener(event)
}

export function publishPostDeleted(postId: string): void {
  publishPostMutation({ type: 'deleted', postId })
}
