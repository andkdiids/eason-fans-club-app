import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveRefreshedUser } from '@/src/auth/refresh-identity'

const verified = { id: 'account-b', uid: 2, nickname: 'B', avatarUrl: null }
test('authoritative refresh identity omits redundant /me roundtrip; legacy fallback remains', async () => {
  let calls = 0
  const fetchMe = async () => { calls++; return verified }
  assert.deepEqual(await resolveRefreshedUser(verified, verified.id, fetchMe), verified)
  assert.equal(calls,0)
  assert.deepEqual(await resolveRefreshedUser(undefined, verified.id, fetchMe), verified)
  assert.equal(calls,1)
})
test('malformed or wrong-account refresh cannot activate another account or fallback silently', async () => {
  let calls = 0
  const fetchMe = async () => { calls++; return verified }
  for (const bad of [null, {...verified,id:'account-a'}, {...verified,uid:'2'}, {...verified,avatarUrl:undefined}]) {
    await assert.rejects(resolveRefreshedUser(bad, verified.id, fetchMe), {status:401})
  }
  assert.equal(calls,0)
  await assert.rejects(resolveRefreshedUser(undefined,'account-a',fetchMe), {status:401})
})