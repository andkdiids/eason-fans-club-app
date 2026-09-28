import * as SecureStore from 'expo-secure-store'
import { createLearningProgressRepository as createRepository } from './repository-core'
import type { LearningKeyValueDriver } from './repository-core'

export { ChunkedLearningStore } from './repository-core'
export type { LearningKeyValueDriver, LearningProgressRepository } from './repository-core'

const secureStoreDriver: LearningKeyValueDriver = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItem: (key) => SecureStore.deleteItemAsync(key),
}

export function createLearningProgressRepository(userId: string) {
  return createRepository(userId, secureStoreDriver)
}
