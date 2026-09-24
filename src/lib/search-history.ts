import * as SecureStore from 'expo-secure-store'
import { normalizeSearchHistory, SEARCH_HISTORY_LIMIT } from '@/src/lib/search-history-core'

const STORAGE_KEY = 'ecfc.mobile.search-history.v1'
export { normalizeSearchHistory, SEARCH_HISTORY_LIMIT }

export async function readSearchHistory() {
  try {
    const value = await SecureStore.getItemAsync(STORAGE_KEY)
    const parsed: unknown = value ? JSON.parse(value) : []
    return normalizeSearchHistory(Array.isArray(parsed) ? parsed : [])
  } catch {
    return []
  }
}

export async function saveSearchHistory(values: readonly string[]) {
  const normalized = normalizeSearchHistory(values)
  await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(normalized))
  return normalized
}

export async function clearSearchHistory() {
  await SecureStore.deleteItemAsync(STORAGE_KEY)
}
