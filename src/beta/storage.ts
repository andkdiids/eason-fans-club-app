import * as SecureStore from 'expo-secure-store'
import { BETA_ACCESS_TOKEN_KEY, BETA_CONFIG_CACHE_KEY, BETA_INSTALLATION_ID_KEY, BETA_VERIFIED_AT_KEY, type BetaConfigCache } from './constants'

export const betaStorage = {
  getInstallationId: () => SecureStore.getItemAsync(BETA_INSTALLATION_ID_KEY),
  setInstallationId: (value: string) => SecureStore.setItemAsync(BETA_INSTALLATION_ID_KEY, value),
  getCredential: () => SecureStore.getItemAsync(BETA_ACCESS_TOKEN_KEY),
  setCredential: (value: string) => SecureStore.setItemAsync(BETA_ACCESS_TOKEN_KEY, value),
  deleteCredential: () => SecureStore.deleteItemAsync(BETA_ACCESS_TOKEN_KEY),
  getVerifiedAt: async () => {
    const value = await SecureStore.getItemAsync(BETA_VERIFIED_AT_KEY)
    const parsed = value ? Number(value) : NaN
    return Number.isFinite(parsed) ? parsed : null
  },
  setVerifiedAt: (value: number) => SecureStore.setItemAsync(BETA_VERIFIED_AT_KEY, String(value)),
  deleteVerifiedAt: () => SecureStore.deleteItemAsync(BETA_VERIFIED_AT_KEY),
  getConfigCache: async (): Promise<BetaConfigCache | null> => {
    const value = await SecureStore.getItemAsync(BETA_CONFIG_CACHE_KEY)
    if (!value) return null
    try {
      const parsed = JSON.parse(value) as Partial<BetaConfigCache>
      return typeof parsed.betaAccessRequired === 'boolean' && typeof parsed.savedAt === 'number' ? { betaAccessRequired: parsed.betaAccessRequired, savedAt: parsed.savedAt } : null
    } catch {
      return null
    }
  },
  setConfigCache: (value: BetaConfigCache) => SecureStore.setItemAsync(BETA_CONFIG_CACHE_KEY, JSON.stringify(value)),
}
