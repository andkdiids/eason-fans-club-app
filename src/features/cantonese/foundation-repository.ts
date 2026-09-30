import * as SecureStore from 'expo-secure-store'
import type { LearningKeyValueDriver } from './repository-core'
import { createFoundationRepository } from './foundation-repository-core'

const secureStoreDriver: LearningKeyValueDriver = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItem: (key) => SecureStore.deleteItemAsync(key),
}

export function createSecureFoundationRepository(userId: string) {
  return createFoundationRepository(userId, secureStoreDriver)
}
