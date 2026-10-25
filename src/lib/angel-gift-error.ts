import { ApiError } from '@/src/api/client'

export type AngelGiftErrorPresentation = Readonly<{
  title: string
  message: string
  kind: 'NETWORK' | 'AUTH' | 'ACCESS' | 'SERVER' | 'CONTRACT' | 'UNKNOWN'
}>

export function angelGiftErrorPresentation(error: unknown, fallback: string): AngelGiftErrorPresentation {
  if (!(error instanceof ApiError)) return { title: '暂时无法加载', message: fallback, kind: 'UNKNOWN' }

  if (error.status === 0) {
    const timeout = error.category === 'TIMEOUT' || error.code === 'TIMEOUT'
    return {
      title: timeout ? '请求超时' : '网络连接失败',
      message: timeout ? '连接服务器超时，请检查网络后重试。' : '暂时无法连接网络，请检查网络后重试。',
      kind: 'NETWORK',
    }
  }

  if (error.status === 401) {
    if (error.authRetryDiagnostic?.retryTokenPresent) {
      return {
        title: '服务暂时不可用',
        message: '已刷新登录状态，但服务器仍未接受当前请求。请稍后重试。',
        kind: 'SERVER',
      }
    }
    return {
      title: '需要重新登录',
      message: '登录状态已失效，请重新登录后再试。',
      kind: 'AUTH',
    }
  }

  if (error.status === 403) {
    return {
      title: '暂不可访问',
      message: '当前账号暂时没有访问天使的礼物的权限。',
      kind: 'ACCESS',
    }
  }

  if (error.status === 404 || error.status === 405) {
    return {
      title: '服务暂未就绪',
      message: '天使的礼物服务暂时不可用，请稍后重试。',
      kind: 'SERVER',
    }
  }

  if (error.status >= 500 || error.category === 'SERVER_ERROR') {
    return {
      title: '服务器暂时不可用',
      message: '服务器暂时出了点问题，请稍后重试。',
      kind: 'SERVER',
    }
  }

  if (error.code === 'API_CONTRACT_ERROR') {
    return {
      title: '服务数据暂不可用',
      message: '天使的礼物服务返回的数据暂不可用，请稍后重试。',
      kind: 'CONTRACT',
    }
  }

  return {
    title: '暂时无法加载',
    message: error.message || fallback,
    kind: 'UNKNOWN',
  }
}
