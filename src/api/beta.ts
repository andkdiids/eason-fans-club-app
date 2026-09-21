import { apiClient } from './client'

export type MobileConfigResponse = { betaAccessRequired: boolean }
export type BetaActivationResponse = { ok: true; credential: string; expiresAt: string | null }
export type BetaVerifyResponse = { valid: true; expiresAt: string | null }

export function getMobileConfig() {
  return apiClient.get<MobileConfigResponse>('/api/mobile/config', { authenticated: false })
}

export function activateBeta(code: string, installationId: string) {
  return apiClient.post<BetaActivationResponse>('/api/mobile/beta/activate', { code, installationId }, { authenticated: false, betaToken: null, betaInstallationId: installationId })
}

export function verifyBeta(credential: string, installationId: string) {
  return apiClient.post<BetaVerifyResponse>('/api/mobile/beta/verify', undefined, { authenticated: false, betaToken: credential, betaInstallationId: installationId })
}
