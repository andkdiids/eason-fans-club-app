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
    throw new ApiError(502, 'MOBILE_CONFIG_INVALID', '移动端配置暂时不可用，请稍后重试', undefined, 'API_CONTRACT_ERROR')
  }
  return { betaAccessRequired: payload.betaAccessRequired }
}

function parseActivation(value: unknown): BetaActivationResponse {
  if (!isRecord(value) || value.ok !== true || typeof value.credential !== 'string' || value.credential.length < 40 || (value.expiresAt !== null && typeof value.expiresAt !== 'string')) {
    throw new ApiError(502, 'BETA_ACTIVATION_CONTRACT_INVALID', '内测验证服务暂时无法完成验证', undefined, 'API_CONTRACT_ERROR')
  }
  return { ok: true, credential: value.credential, expiresAt: value.expiresAt }
}

function parseVerification(value: unknown): BetaVerifyResponse {
  if (!isRecord(value) || value.valid !== true || (value.expiresAt !== null && typeof value.expiresAt !== 'string')) {
    throw new ApiError(502, 'BETA_VERIFY_CONTRACT_INVALID', '内测资格暂时无法确认', undefined, 'API_CONTRACT_ERROR')
  }
  return { valid: true, expiresAt: value.expiresAt }
}

export function getMobileConfig() {
  return apiClient.get<MobileConfigResponse>('/api/mobile/config', {
    authenticated: false,
    accessToken: null,
    betaToken: null,
    betaInstallationId: null,
  }, (payload) => parseMobileConfig(payload))
}

export function activateBeta(code: string, installationId: string) {
  return apiClient.post<BetaActivationResponse>('/api/mobile/beta/activate', { code, installationId }, {
    authenticated: false,
    accessToken: null,
    betaToken: null,
    betaInstallationId: installationId,
  }, (payload) => parseActivation(payload))
}

export function verifyBeta(credential: string, installationId: string) {
  return apiClient.post<BetaVerifyResponse>('/api/mobile/beta/verify', undefined, {
    authenticated: false,
    accessToken: null,
    betaToken: credential,
    betaInstallationId: installationId,
  }, (payload) => parseVerification(payload))
}
