import { apiClient } from '@/src/api/client'

export type PushRegisterInput = {
  expoPushToken: string
  installationId: string
  appVersion: string
  platform: 'android' | 'ios'
}

export type PushRegisterResponse = {
  ok: boolean
  code?: string
  message?: string
  registered?: boolean
}

export function registerDevicePushToken(input: PushRegisterInput): Promise<PushRegisterResponse> {
  return apiClient.post<PushRegisterResponse>('/api/mobile/push/tokens', input, {
    authenticated: true,
  })
}

export function unregisterDevicePushToken(expoPushToken: string): Promise<PushRegisterResponse> {
  return apiClient.post<PushRegisterResponse>('/api/mobile/push/tokens/unregister', { expoPushToken }, {
    authenticated: true,
  })
}
