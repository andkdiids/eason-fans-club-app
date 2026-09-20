import * as SecureStore from 'expo-secure-store'
import { createAuthStorage } from '@/src/auth/storage-adapter'

export const authStorage = createAuthStorage({
  getItemAsync: SecureStore.getItemAsync,
  setItemAsync: SecureStore.setItemAsync,
  deleteItemAsync: SecureStore.deleteItemAsync,
})

export const getRefreshToken = authStorage.getRefreshToken
export const setRefreshToken = authStorage.setRefreshToken
export const deleteRefreshToken = authStorage.deleteRefreshToken
