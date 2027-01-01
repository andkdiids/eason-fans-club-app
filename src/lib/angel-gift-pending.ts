import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { createPendingDrawRepository, type PendingAngelGiftDraw } from './angel-gift-batch'

async function keyFor(userId: string) {
  if (!userId) throw new Error('MISSING_DRAW_USER')
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, userId)
  return `ecfc.angelgift.pending.${hash}`
}

const repository = createPendingDrawRepository(SecureStore, keyFor)

export async function readPendingAngelGiftDraw(userId: string) {
  return repository.read(userId)
}

export async function savePendingAngelGiftDraw(userId: string, pending: PendingAngelGiftDraw) {
  await repository.save(userId, pending)
}

export async function clearPendingAngelGiftDraw(userId: string) {
  await repository.clear(userId)
}

export async function clearMatchingPendingAngelGiftDraw(userId: string, expected: PendingAngelGiftDraw) {
  return repository.clearMatching(userId, expected)
}
