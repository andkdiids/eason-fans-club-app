import { ApiError } from '@/src/api/client'

export function isBetaAccessRetryableError(error: unknown) {
  return error instanceof ApiError && ['NETWORK_ERROR', 'DNS_ERROR', 'TLS_ERROR', 'TIMEOUT', 'SERVER_ERROR'].includes(error.category)
}

export function betaAccessErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'BETA_INVALID') return '内测码无效，请检查后重试'
    if (error.code === 'BETA_USED') return '该内测码已被使用'
    if (error.code === 'BETA_EXPIRED') return '该内测码已过期'
    if (error.code === 'BETA_REVOKED' || error.code === 'BETA_CREDENTIAL_INVALID') return '你的内测资格已失效，请重新验证'
    if (error.code === 'BETA_REQUIRED') return '请先完成内测验证'
    if (error.code === 'BETA_NOT_ELIGIBLE' || error.code === 'NOT_ELIGIBLE') return '当前账号暂未获得内测资格'
    if (error.code === 'RATE_LIMITED') return '尝试次数过多，请稍后再试'
    if (error.code === 'AUTH_REQUIRED' || error.code === 'UNAUTHENTICATED') return '请先登录或恢复身份后再继续'
    if (error.code === 'CSRF_BLOCKED') return '内测验证请求暂时无法完成，请稍后重试'
    if (['NETWORK_ERROR', 'DNS_ERROR', 'TLS_ERROR', 'TIMEOUT'].includes(error.category)) return '暂时无法连接服务器，请稍后重试'
    if (error.category === 'SERVER_ERROR') return '服务器暂时出了点问题，请稍后重试'
    if (error.category === 'AUTH_ERROR') return '内测资格验证未能确认，请重新验证'
    if (error.category === 'JSON_PARSE_ERROR' || error.category === 'API_CONTRACT_ERROR') return '服务器返回的数据暂时无法验证，请稍后重试'
    if (error.status === 403) return '当前账号暂未获得内测资格'
    if (error.status === 404 || error.status === 405) return '内测验证服务暂时不可用，请稍后重试'
  }
  return '内测验证暂时无法完成，请稍后重试'
}
