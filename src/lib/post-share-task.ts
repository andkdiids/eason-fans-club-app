import { apiClient } from '@/src/api/client'
import type { GlobalShareTarget } from '@/src/lib/global-share'

export type PostShareTask = Readonly<{ postId: string; generation: number }>

type ShareTaskClient = {
  getSessionGeneration(): number
  getAccessToken(): string | null
  post<T>(path: string, body: unknown, options: { authenticated: true }): Promise<T>
}

/** Hold the account generation before a native share/clipboard operation. Never retain credentials. */
export function capturePostShareTask(target: GlobalShareTarget, client: ShareTaskClient = apiClient): PostShareTask | null {
  if (target.kind !== 'post' || !client.getAccessToken()) return null
  const postId = target.postId.trim()
  return postId && postId.length <= 191 ? { postId, generation: client.getSessionGeneration() } : null
}

/** Same idempotent server action as Web; call only after the corresponding share action succeeds. */
export async function completePostShareTask(task: PostShareTask | null, client: ShareTaskClient = apiClient): Promise<boolean> {
  if (!task || !client.getAccessToken() || client.getSessionGeneration() !== task.generation) return false
  try {
    const response = await client.post<{ ok?: boolean }>('/api/growth/actions/share', { contentId: task.postId }, { authenticated: true })
    return client.getSessionGeneration() === task.generation && response.ok === true
  } catch {
    // Sharing has already succeeded. A tracking failure must never re-send the share.
    return false
  }
}