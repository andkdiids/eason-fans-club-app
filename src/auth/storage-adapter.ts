const REFRESH_TOKEN_KEY = 'ecfc.refresh_token'

export type SecureStoreAdapter = {
  getItemAsync: (key: string) => Promise<string | null>
  setItemAsync: (key: string, value: string) => Promise<void>
  deleteItemAsync: (key: string) => Promise<void>
}

export function createAuthStorage(store: SecureStoreAdapter) {
  return {
    getRefreshToken: () => store.getItemAsync(REFRESH_TOKEN_KEY),
    setRefreshToken: (value: string) => store.setItemAsync(REFRESH_TOKEN_KEY, value),
    deleteRefreshToken: () => store.deleteItemAsync(REFRESH_TOKEN_KEY),
    clear: () => store.deleteItemAsync(REFRESH_TOKEN_KEY),
  }
}
