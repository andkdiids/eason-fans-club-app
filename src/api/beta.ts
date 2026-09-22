import { ApiError, apiClient } from './client'

export type MobileConfigResponse = { betaAccessRequired: boolean }
export type BetaActivationResponse = { ok: true; credential: string; expiresAt: string | null }
export type BetaVerifyResponse = { valid: true; expiresAt: string | null }

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function parseMobileConfig(value: unknown): MobileConfigResponse {
  const payload = isRecord(value) && value.ok === true && isRecord(value.data) ? value.data : value
  if (!isRecord(payload) || typeof payload.betaAccessRequired !== 'boolean') {
    throw new ApiError(502, 'MOBILE_CONFIG_INVALID', '移动端配置暂时不可用，请稍后重试')
  }
  return { betaAccessRequired: payload.betaAccessRequired }
}

export function getMobileConfig() {
  return apiClient.get<unknown>('/api/mobile/config', { authenticated: false }).then(parseMobileConfig)
}

export function activateBeta(code: string, installationId: string) {
  return apiClient.post<BetaActivationResponse>('/api/mobile/beta/activate', { code, installationId }, { authenticated: false, betaToken: null, betaInstallationId: installationId })
}

export function verifyBeta(credential: string, installationId: string) {
  return apiClient.post<BetaVerifyResponse>('/api/mobile/beta/verify', undefined, { authenticated: false, betaToken: credential, betaInstallationId: installationId })
}
