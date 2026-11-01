import assert from 'node:assert/strict'
import test from 'node:test'
import { createAccountStorage, MAX_SAVED_ACCOUNTS, SavedAccountLimitError, SavedAccountUnavailableError } from '@/src/auth/account-storage'

function harness() {
  const values = new Map<string, string>()
  return {
    values,
    storage: createAccountStorage({
      getItemAsync: async (key) => values.get(key) ?? null,
      setItemAsync: async (key, value) => { values.set(key, value) },
      deleteItemAsync: async (key) => { values.delete(key) },
    }, () => 100),
  }
}

function user(id: string, uid: number) {
  return { id, uid, nickname: `用户 ${id}`, avatarUrl: null }
}

test('saves three accounts securely and rejects a fourth without replacing existing accounts', async () => {
  const { storage } = harness()
  await storage.saveAndActivate(user('a', 8), 'refresh-a')
  await storage.saveAndActivate(user('b', 9), 'refresh-b')
  await storage.saveAndActivate(user('c', 10), 'refresh-c')
  await assert.rejects(storage.saveAndActivate(user('d', 11), 'refresh-d'), SavedAccountLimitError)
  assert.equal(MAX_SAVED_ACCOUNTS, 3)
  assert.deepEqual((await storage.getAccounts()).map((account) => account.id), ['c', 'b', 'a'])
  assert.equal(await storage.getActiveAccountId(), 'c')
  assert.equal(await storage.getAccountRefreshToken('a'), 'refresh-a')
  assert.equal(await storage.getAccountRefreshToken('d'), null)
})

test('activating a saved account updates the active credential and recent-use ordering', async () => {
  const { storage } = harness()
  await storage.saveAndActivate(user('a', 8), 'refresh-a')
  await storage.saveAndActivate(user('b', 9), 'refresh-b')
  await storage.activateAccount(user('a', 8), 'refresh-a-rotated')
  assert.equal(await storage.getActiveAccountId(), 'a')
  assert.equal(await storage.getRefreshToken(), 'refresh-a-rotated')
  assert.equal(await storage.getAccountRefreshToken('a'), 'refresh-a-rotated')
  assert.deepEqual((await storage.getAccounts()).map((account) => account.id), ['a', 'b'])
})

test('removing a non-current account only removes that device credential', async () => {
  const { storage } = harness()
  await storage.saveAndActivate(user('a', 8), 'refresh-a')
  await storage.saveAndActivate(user('b', 9), 'refresh-b')
  await storage.removeAccount('a')
  assert.equal(await storage.getActiveAccountId(), 'b')
  assert.equal(await storage.getRefreshToken(), 'refresh-b')
  assert.equal(await storage.getAccountRefreshToken('a'), null)
  assert.deepEqual((await storage.getAccounts()).map((account) => account.id), ['b'])
})

test('a switch that reaches storage after its account was removed fails without restoring that account', async () => {
  const { storage } = harness()
  await storage.saveAndActivate(user('a', 8), 'refresh-a')
  await storage.saveAndActivate(user('b', 9), 'refresh-b')
  await storage.removeAccount('a')
  await assert.rejects(storage.activateAccount(user('a', 8), 'late-refresh-a'), SavedAccountUnavailableError)
  assert.equal(await storage.getActiveAccountId(), 'b')
  assert.equal(await storage.getAccountRefreshToken('a'), null)
  assert.deepEqual((await storage.getAccounts()).map((account) => account.id), ['b'])
})

test('an expired account is marked for relogin without clearing other saved credentials', async () => {
  const { storage } = harness()
  await storage.saveAndActivate(user('a', 8), 'refresh-a')
  await storage.saveAndActivate(user('b', 9), 'refresh-b')
  const accounts = await storage.markNeedsRelogin('a')
  assert.equal(await storage.getAccountRefreshToken('a'), null)
  assert.equal(await storage.getAccountRefreshToken('b'), 'refresh-b')
  assert.equal(accounts.find((account) => account.id === 'a')?.needsRelogin, true)
  assert.equal(await storage.getActiveAccountId(), 'b')
})

test('refresh token writes and clears are guarded by the account that started refresh', async () => {
  const { storage } = harness()
  await storage.saveAndActivate(user('a', 8), 'refresh-a')
  await storage.saveAndActivate(user('b', 9), 'refresh-b')

  assert.equal(await storage.setRefreshToken('late-a-token', 'a'), false)
  assert.equal(await storage.deleteRefreshToken('a'), false)
  assert.equal(await storage.getActiveAccountId(), 'b')
  assert.equal(await storage.getRefreshToken(), 'refresh-b')
  assert.equal(await storage.getAccountRefreshToken('a'), 'refresh-a')
})
