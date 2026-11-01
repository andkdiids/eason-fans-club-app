import { apiClient } from '@/src/api/client'
import type { RefreshAuthResponse } from '@/src/api/session'
import type { LoginInput } from '@/src/auth/types'
import type { UserSummary } from '@/src/types/user'

export type AuthResponse = RefreshAuthResponse & {
  user: UserSummary
}

export type AuthMeResponse = {
  user: UserSummary
}

export type LogoutResponse = {
  ok: boolean
}

function credentialsBody(input: LoginInput) {
  return {
    identifierType: input.identifierType,
    identifier: input.identifier,
    password: input.password,
    ...(input.identifierType === 'phone' ? { phoneCountry: input.phoneCountry || 'CN' } : {}),
  }
}

export function login(input: LoginInput) {
  return apiClient.post<AuthResponse>('/api/mobile/auth/login', credentialsBody(input))
}

export function refresh(refreshToken: string) {
  return apiClient.post<RefreshAuthResponse>('/api/mobile/auth/refresh', { refreshToken }, { skipRefresh: true })
}

export function getCurrentUser(accessToken?: string) {
  return apiClient.get<AuthMeResponse>('/api/mobile/auth/me', accessToken
    ? { accessToken, skipRefresh: true }
    : { authenticated: true })
}

export function logout(refreshToken: string | null, accessToken: string | null) {
  return apiClient.post<LogoutResponse>(
    '/api/mobile/auth/logout',
    refreshToken ? { refreshToken } : undefined,
    { accessToken, skipRefresh: true },
  )
}
