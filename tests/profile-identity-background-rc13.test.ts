import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { findPublicProfileByUid, profileMatchesTarget, profileTargetKey } from '../src/lib/profile-target'

test('public lookup chooses the requested UID and never falls back to another result', () => {
  const users = [
    { id: 'a', uid: 21, profile: { backgroundUrl: 'https://example.test/a.jpg' } },
    { id: 'b', uid: '22', profile: { backgroundUrl: 'https://example.test/b.jpg' } },
  ]
  assert.equal(findPublicProfileByUid(users, 22), users[1])
  assert.equal(findPublicProfileByUid(users, 21), users[0])
  assert.equal(findPublicProfileByUid(users, 23), null)
})

test('profile identity guard rejects stale routes and another self account', () => {
  const a = { id: 'account-a', uid: 21 }
  assert.equal(profileMatchesTarget(a, 21, true, 'account-a'), true)
  assert.equal(profileMatchesTarget(a, 21, true, 'account-b'), false)
  assert.equal(profileMatchesTarget(a, 22, false, 'account-a'), false)
  assert.equal(profileMatchesTarget(null, 21, false, 'account-a'), false)
})

test('public and self targets are invalidated when the active account changes', () => {
  assert.notEqual(profileTargetKey(22, 'account-a', false), profileTargetKey(22, 'account-b', false))
  assert.notEqual(profileTargetKey(21, 'account-a', true), profileTargetKey(21, 'account-b', false))
  assert.notEqual(profileTargetKey(21, 'account-a', false), profileTargetKey(22, 'account-a', false))
})

test('view gates stale profiles and keeps the existing image failure fallback', () => {
  const view = readFileSync('src/components/FullProfileV7View.tsx', 'utf8')
  const hero = readFileSync('src/components/FullProfileView.tsx', 'utf8')
  assert.match(view, /loadedTargetKey === targetKey && profileMatchesTarget/)
  assert.match(view, /findPublicProfileByUid\(\(await profileApi\.lookup\(uid\)\)\.results, uid\)/)
  assert.match(view, /if \(!profileMatchesCurrentTarget && \(profileLoading/)
  assert.match(hero, /resolveMediaUrl\(profile\.backgroundUrl\)/)
  assert.match(hero, /backgroundFailed \? null/)
})
