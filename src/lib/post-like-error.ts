import { ApiError } from '@/src/api/client'

export function postLikeErrorMessage(error: unknown, locallyAuthenticated: boolean, accessTokenPresent: boolean) {
  if (error instanceof ApiError) {
    if (error.status === 401 && (!locallyAuthenticated || !accessTokenPresent)) return '登录状态已失效，请重新登录后再试。'
    if (error.status === 401 && locallyAuthenticated && accessTokenPresent) return '操作失败，请稍后重试。'
    return error.message || '点赞失败，请稍后重试'
  }
  return '网络连接失败，点赞状态已恢复，请重试。'
}
