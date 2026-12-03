import { apiClient } from '@/src/api/client'
import { randomUUID, digestStringAsync, CryptoDigestAlgorithm } from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { parseDoorComments, parseDoorDetail, parseDoorPage } from '@/src/lib/anywhere-door'

const root = '/api/anywhere-door'
const auth = { authenticated: true }
const id = encodeURIComponent
export const anywhereDoorApi = {
  feed: (cursor?: string | null) => apiClient.get(root + '?commentsPreview=1' + (cursor ? '&cursor=' + id(cursor) : ''), auth, parseDoorPage),
  detail: (postId: string, focus?: string) => apiClient.get(root + '/' + id(postId) + (focus ? '?focus=' + id(focus) : ''), auth, parseDoorDetail),
  comments: (postId: string, cursor?: string | null, parentId?: string) => {
    const query = new URLSearchParams({ limit: '20' })
    if (cursor) query.set('cursor', cursor)
    if (parentId) query.set('parentId', parentId)
    return apiClient.get(`${root}/${id(postId)}/comments?${query}`, auth, parseDoorComments)
  },
  like: async (postId: string, liked: boolean) => {
    const result = await apiClient.post<{ liked: boolean; likeCount: number }>(`${root}/${id(postId)}/like`, { liked }, auth)
    if (typeof result?.liked !== 'boolean' || !Number.isSafeInteger(result.likeCount) || result.likeCount < 0) throw Error('点赞结果尚未确认，请重试')
    return result
  },
  comment: async (userId: string, postId: string, content: string, parentId?: string) => {
    const session = apiClient.getSessionGeneration()
    // Persist only the payload fingerprint and retry identity, never text or tokens.
    const fingerprint = await digestStringAsync(CryptoDigestAlgorithm.SHA256, JSON.stringify([userId, postId, parentId || null, content]))
    const storageKey = 'anywhere-door-submission-' + fingerprint
    let key = await SecureStore.getItemAsync(storageKey)
    if (!key) { key = randomUUID(); await SecureStore.setItemAsync(storageKey, key) }
    if (session !== apiClient.getSessionGeneration()) throw Error('账号状态已变化，请在当前账号下重试')
    const result = await apiClient.post<{ comment: { id: string } }>(`${root}/${id(postId)}/comments`, { content, parentId }, { ...auth, headers: { 'Idempotency-Key': key } })
    if (typeof result?.comment?.id !== 'string') throw Error('评论提交结果尚未确认，请重试')
    // A cleanup failure must not turn a committed write into a failed submission.
    await SecureStore.deleteItemAsync(storageKey).catch(() => undefined)
    return result
  },
  remove: (commentId: string) => apiClient.delete(`${root}/comments/${id(commentId)}`, auth),
}
