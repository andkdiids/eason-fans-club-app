import { createAccountStorage } from '@/src/auth/account-storage'

export type SecureStoreAdapter = {
  getItemAsync: (key: string) => Promise<string | null>
  setItemAsync: (key: string, value: string) => Promise<void>
  deleteItemAsync: (key: string) => Promise<void>
}

export function createAuthStorage(store: SecureStoreAdapter) {
  const accounts = createAccountStorage(store)
  return {
    ...accounts,
    getRefreshToken: accounts.getRefreshToken,
    setRefreshToken: accounts.setRefreshToken,
    deleteRefreshToken: accounts.deleteRefreshToken,
    clear: () => store.deleteItemAsync('ecfc.refresh_token'),
  }
}
