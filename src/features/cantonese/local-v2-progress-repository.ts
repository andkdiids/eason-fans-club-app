import * as SecureStore from 'expo-secure-store'
import { createLocalCantoneseV2Repository } from './local-v2-progress-core'

const secureStoreDriver = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  deleteItem: (key: string) => SecureStore.deleteItemAsync(key),
}

export function createSecureLocalCantoneseV2Repository(userId: string) {
  return createLocalCantoneseV2Repository(userId, secureStoreDriver)
}