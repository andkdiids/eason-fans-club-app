import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { ApiClient } from '../src/api/client'
import { ProfileApi } from '../src/api/profile'
import { profileRelationStateFromResponse, resolveProfileInternalId } from '../src/lib/profile-view-model'

test('UID 00001 lookup targets the server relationship route with the internal user ID and Bearer auth', async () => {
  const calls: { method: string; path: string; authenticated: boolean }[] = []
  const profileResult = { id: 'db-user-id-00001', uid: 1, nickname: '测试账号', avatarUrl: null }
  const relationshipResult = {
    relationship: { state: 'FOLLOWING', viewerFollowsTarget: true, targetFollowsViewer: false, blocked: false, canMessage: false },
    counts: { followers: 7, following: 3 },
  }
  const client = {
    get: async <T>(path: string, options?: { authenticated?: boolean }) => {
      calls.push({ method: 'GET', path, authenticated: options?.authenticated === true })
      if (path === '/api/friends/list?q=00001') return { results: [profileResult] } as T
      if (path === '/api/users/db-user-id-00001/relationship') return relationshipResult as T
      throw new Error('Unexpected relationship contract path')
    },
  } as unknown as ApiClient
  const api = new ProfileApi(client)

  const lookup = await api.lookup(1)
  const targetId = resolveProfileInternalId(lookup.results[0])
  const response = await api.relationship(targetId)

  assert.equal(targetId, 'db-user-id-00001')
  assert.deepEqual(calls, [
    { method: 'GET', path: '/api/friends/list?q=00001', authenticated: true },
    { method: 'GET', path: '/api/users/db-user-id-00001/relationship', authenticated: true },
  ])
  assert.equal(profileRelationStateFromResponse(response), 'FOLLOWING')
  assert.deepEqual(response.counts, { followers: 7, following: 3 })
  assert.equal(calls.some((call) => call.path === '/api/users/00001/relationship' || call.path === '/api/users/1/relationship'), false)
})

test('relationship response is parsed from the deployed JSON envelope', () => {
  assert.equal(profileRelationStateFromResponse({
    relationship: { state: 'MUTUAL', viewerFollowsTarget: true, targetFollowsViewer: true, blocked: false },
    counts: { followers: 12, following: 8 },
  }), 'MUTUAL')
})
test('self profile resolves locally and never calls the relationship endpoint', () => {
  const screen = readFileSync('src/components/FullProfileV7View.tsx', 'utf8')
  const loadSocial = screen.slice(screen.indexOf('const loadSocial = useCallback'))
  const selfBranch = loadSocial.indexOf('if (isSelf) {')
  const relationshipRequest = loadSocial.indexOf('profileApi.relationship(targetProfile.id)')
  assert.ok(selfBranch >= 0 && relationshipRequest > selfBranch)
  const selfHandling = loadSocial.slice(selfBranch, relationshipRequest)
  assert.match(selfHandling, /setRelationshipLoading\(false\)/)
  assert.match(selfHandling, /relationshipState: 'SELF'/)
})
