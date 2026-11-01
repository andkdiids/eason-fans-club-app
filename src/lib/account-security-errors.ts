import { ApiError, isSessionAuthenticationError } from '@/src/api/client'

export function accountSecurityErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback
  if (error.category === 'NETWORK_ERROR' || error.category === 'DNS_ERROR' || error.category === 'TLS_ERROR' || error.category === 'TIMEOUT') {
    return '网络暂时无法连接，请检查网络后重试'
  }
  if (error.status === 429) return '操作过于频繁，请稍后再试'
  if (error.status >= 500) return '服务暂时不可用，请稍后重试'
  if (error.code === 'RESET_CHALLENGE_INVALID' || error.code === 'RESET_TOKEN_INVALID' || error.code === 'RESET_TOKEN_USED') {
    return '验证已过期或无效，请重新开始找回流程'
  }
  if (isSessionAuthenticationError(error)) return '登录状态已失效，请重新登录'
  if (error.status === 401) return '操作未完成，请稍后重试'
  return error.message || fallback
}
