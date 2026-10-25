export type PostLikeSnapshot = { likedByMe: boolean; likeCount: number }
export type PostLikeResponse = { isLiked: boolean; likeCount: number }

export function togglePostLikeSnapshot(snapshot: PostLikeSnapshot): PostLikeSnapshot {
  const likedByMe = !snapshot.likedByMe
  return { likedByMe, likeCount: Math.max(0, snapshot.likeCount + (likedByMe ? 1 : -1)) }
}

export function confirmPostLikeSnapshot(response: PostLikeResponse): PostLikeSnapshot {
  return { likedByMe: response.isLiked, likeCount: Math.max(0, response.likeCount) }
}

export class PostLikeMutationGuard {
  private readonly pending = new Set<string>()

  begin(postId: string) {
    if (this.pending.has(postId)) return false
    this.pending.add(postId)
    return true
  }

  end(postId: string) {
    this.pending.delete(postId)
  }

  isPending(postId: string) {
    return this.pending.has(postId)
  }
}

const postLikeListeners = new Set<(postId: string, snapshot: PostLikeSnapshot) => void>()

export function publishPostLikeSnapshot(postId: string, snapshot: PostLikeSnapshot) {
  for (const listener of postLikeListeners) listener(postId, snapshot)
}

export function subscribePostLikeSnapshots(listener: (postId: string, snapshot: PostLikeSnapshot) => void) {
  postLikeListeners.add(listener)
  return () => { postLikeListeners.delete(listener) }
}
