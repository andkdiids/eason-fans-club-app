import type { PushRegistrationDiagnostics } from '@/src/features/push-notifications/device-registration'

export type PushServiceState = 'ready' | 'unconfigured' | 'error' | 'pending'

export type PushServiceSummary = {
  state: PushServiceState
  title: string
  detail: string
}

export const PUSH_OUTCOME_LABEL: Record<string, string> = {
  registered: '已注册',
  unconfigured: '未配置推送凭据',
  'permission-undetermined': '等待系统授权',
  'permission-denied': '系统已禁止通知',
  error: '注册失败',
  unavailable: '当前设备不支持',
}

/**
 * Describes the push service from reliable evidence only: the build-time EAS
 * project id and the persisted result of the last real registration attempt.
 * There is no "looks fine" state — an unconfigured build says so.
 */
export function summarizePushService(input: {
  serviceConfigured: boolean
  diagnostics: PushRegistrationDiagnostics | null
}): PushServiceSummary {
  if (!input.serviceConfigured) {
    return {
      state: 'unconfigured',
      title: '推送服务未配置',
      detail: '当前安装包未包含推送配置，无法取得推送令牌，因此无法在 App 未打开时收到远程通知。',
    }
  }
  const outcome = input.diagnostics?.outcome
  if (outcome === 'registered') {
    return { state: 'ready', title: '推送服务已注册', detail: '本机已绑定当前账号，可在 App 未打开时收到远程通知。' }
  }
  if (outcome === 'error') {
    return {
      state: 'error',
      title: '推送服务注册异常',
      detail: `返回：${input.diagnostics?.detail || 'REGISTER_FAILED'}`,
    }
  }
  return { state: 'pending', title: '推送服务等待注册', detail: '已包含推送凭据，将在授权后完成令牌注册。' }
}
