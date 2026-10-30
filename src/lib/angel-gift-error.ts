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
      message: timeout ? '连接超时，请检查网络后重试。' : '暂时无法连接网络，请检查网络后重试。',
      kind: 'NETWORK',
    }
  }

  if (error.status === 401) {
    if (error.authRetryDiagnostic?.retryTokenPresent) {
      return {
        title: '暂时无法完成请求',
        message: '登录状态已刷新，但当前请求仍未成功，请稍后重试。',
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
      title: '暂时无法完成请求',
      message: '天使的礼物暂时不可用，请稍后重试。',
      kind: 'SERVER',
    }
  }

  if (error.status >= 500 || error.category === 'SERVER_ERROR') {
    return {
      title: '暂时无法完成请求',
      message: '暂时出了点问题，请稍后重试。',
      kind: 'SERVER',
    }
  }

  if (error.code === 'API_CONTRACT_ERROR') {
    return {
      title: '内容暂不可用',
      message: '天使的礼物暂时无法读取，请稍后重试。',
      kind: 'CONTRACT',
    }
  }

  return {
    title: '暂时无法加载',
    message: error.message || fallback,
    kind: 'UNKNOWN',
  }
}
