import appConfig from '../../app.json'

export const BETA_INSTALLATION_ID_KEY = 'ecfc_beta_installation_id'
export const BETA_ACCESS_TOKEN_KEY = 'ecfc_beta_access_token'
export const BETA_VERIFIED_AT_KEY = 'ecfc_beta_verified_at'
export const BETA_CONFIG_CACHE_KEY = 'ecfc_beta_config_cache'
export const BETA_CONFIG_CACHE_GRACE_MS = 24 * 60 * 60 * 1000
export const BETA_CLIENT_NAME = 'android'
export const BETA_APP_VERSION = '1.0.0-beta.4'
export const APP_BETA_GATE_ENABLED = appConfig.expo.extra.APP_BETA_GATE_ENABLED === 'YES'

export type BetaConfigCache = {
  betaAccessRequired: boolean
  savedAt: number
}

export type BetaAccessStatus = 'booting' | 'bypassed' | 'valid' | 'needs-activation' | 'request-error'
