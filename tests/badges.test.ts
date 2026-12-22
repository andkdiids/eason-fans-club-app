import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { BadgesApi } from '../src/api/badges'
import { ApiClient } from '../src/api/client'
import { badgeStatusLabel, canEquipBadge, filterBadges, formatBadgeProgress, swapBadgeIds } from '../src/lib/badges'
import type { Badge } from '../src/types/badges'

const source = (relativePath: string) => readFileSync(join(process.cwd(), relativePath), 'utf8')

function badge(overrides: Partial<Badge> = {}): Badge {
  return {
    id: 'badge-1',
    name: '测试勋章',
    imageUrl: null,
    effectType: 'NONE',
    nicknameEffect: 'NONE',
    nicknameColor: null,
    nicknameGradientStart: null,
    nicknameGradientEnd: null,
    rarity: 'COMMON',
    description: null,
    acquisitionDescription: null,
    visibility: 'PUBLIC',
    grantType: 'AUTO',
    isWearable: true,
    isEnabled: true,
    sortOrder: 1,
    status: 'NOT_OBTAINED',
    obtainedAt: null,
    isEquipped: false,
    ...overrides,
  }
}

test('badge filters preserve server visibility and never invent SECRET placeholders', () => {
  const publicUnowned = badge({ id: 'public', name: '公开', visibility: 'PUBLIC', status: 'NOT_OBTAINED' })
  const hiddenUnowned = badge({ id: 'hidden', name: '???', visibility: 'HIDDEN', status: 'HIDDEN' })
  const owned = badge({ id: 'owned', name: '已获得', status: 'OBTAINED', obtainedAt: '2026-09-21T00:00:00.000Z' })
  const items = [publicUnowned, hiddenUnowned, owned]

  assert.deepEqual(filterBadges(items, 'ALL').map((item) => item.id), ['public', 'hidden', 'owned'])
  assert.deepEqual(filterBadges(items, 'OWNED').map((item) => item.id), ['owned'])
  assert.deepEqual(filterBadges(items, 'UNOWNED').map((item) => item.id), ['public', 'hidden'])
  assert.equal(filterBadges(items, 'ALL').some((item) => item.visibility === 'SECRET'), false)
})

test('badge detail and progress display use only server DTO values', () => {
  const progress = { current: 3, target: 5, percentage: 60, operator: 'GTE' as const, unitLabel: '次' }
  assert.equal(formatBadgeProgress(progress), '3/5 次')
  assert.equal(formatBadgeProgress({ ...progress, progressUnsupported: true }), null)
  assert.equal(formatBadgeProgress(null), null)
  assert.equal(badgeStatusLabel(badge({ status: 'HIDDEN', name: '???' })), '???')
  assert.equal(badgeStatusLabel(badge({ status: 'OBTAINED', isGrayed: true })), '已获得 · 暂不可佩戴')
})

test('equip gating and reorder preserve server equipment semantics without a local count limit', () => {
  assert.equal(canEquipBadge(badge({ status: 'OBTAINED' })), true)
  assert.equal(canEquipBadge(badge({ status: 'OBTAINED', isGrayed: true })), false)
  assert.equal(canEquipBadge(badge({ status: 'OBTAINED', isWearable: false })), false)
  assert.equal(canEquipBadge(badge({ status: 'HIDDEN' })), false)
  assert.deepEqual(swapBadgeIds(['a', 'b', 'c', 'd'], 0, 3), ['b', 'c', 'd', 'a'])
  assert.deepEqual(swapBadgeIds(['a', 'b'], -1, 1), ['a', 'b'])
  assert.deepEqual(swapBadgeIds(['a', 'b'], 0, 0), ['a', 'b'])
})

test('Badge Phase 1 uses the canonical Bearer API endpoints and server mutations', () => {
  const api = source('src/api/badges.ts')
  for (const endpoint of [
    '/api/users/me/badges',
    '/api/users/me/badges/${encodeURIComponent(badgeId)}',
    '/api/badge-series/${encodeURIComponent(seriesId)}',
    '/api/users/me/badge/equip',
  ]) assert.match(api, new RegExp(endpoint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(api, /authenticated: true/)
  assert.match(api, /method: 'DELETE'/)
  assert.match(api, /badgeIds/)
})

test('badge adapter sends Bearer requests and exact mutation payloads', async () => {
  const client = new ApiClient('https://api.example.test')
  client.configureAuthSession({
    getRefreshToken: async () => 'refresh-for-test',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => ({
      accessToken: 'refreshed-badge-access',
      accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
      refreshToken: 'refreshed-badge-token',
      refreshTokenExpiresAt: '2099-02-01T00:00:00.000Z',
    }),
  })
  client.setAccessToken('badge-access-token')
  const api = new BadgesApi(client)
  const calls: { url: string; method: string; authorization: string; body?: unknown }[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    calls.push({
      url: String(input),
      method: init?.method || 'GET',
      authorization: new Headers(init?.headers).get('Authorization') || '',
      body: init?.body ? JSON.parse(String(init.body)) as unknown : undefined,
    })
    return new Response('{}', { status: 200 })
  }
  try {
    await api.collection()
    await api.publicCollection(8)
    await api.detail('badge/one')
    await api.series('series/one')
    await api.equip('badge-a')
    await api.unequip('badge-a')
    await api.reorder(['badge-b', 'badge-a'])
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.deepEqual(calls.map((call) => [call.method, call.url]), [
    ['GET', 'https://api.example.test/api/users/me/badges'],
    ['GET', 'https://api.example.test/api/users/00008/badges'],
    ['GET', 'https://api.example.test/api/users/me/badges/badge%2Fone'],
    ['GET', 'https://api.example.test/api/badge-series/series%2Fone'],
    ['POST', 'https://api.example.test/api/users/me/badge/equip'],
    ['DELETE', 'https://api.example.test/api/users/me/badge/equip'],
    ['PUT', 'https://api.example.test/api/users/me/badge/equip'],
  ])
  assert.equal(calls.every((call) => call.authorization === 'Bearer badge-access-token'), true)
  assert.deepEqual(calls[4].body, { badgeId: 'badge-a' })
  assert.deepEqual(calls[5].body, { badgeId: 'badge-a' })
  assert.deepEqual(calls[6].body, { badgeIds: ['badge-b', 'badge-a'] })
})

test('Badge Phase 1 keeps an in-profile badge wall and its standalone native center', () => {
  const profile = source('src/components/FullProfileView.tsx')
  const center = source('app/badges.tsx')
  const detail = source('app/badges/[badgeId].tsx')
  const series = source('app/badge-series/[seriesId].tsx')
  assert.match(profile, /<ProfileBadgeGridRow badges=\{item\.items\} columns=\{columns\}/)
  assert.doesNotMatch(profile, /router\.push\('\/badges'\)/)
  assert.match(center, /useFocusEffect/)
  assert.match(center, /重新加载|ErrorView/)
  assert.match(detail, /progress/)
  assert.match(series, /percentage/)
})

test('mutation failures reload canonical equipment and image failures use a safe fallback', () => {
  const center = source('app/badges.tsx')
  const detail = source('app/badges/[badgeId].tsx')
  const image = source('src/components/BadgeImage.tsx')
  assert.match(center, /Always reload after a failed mutation/)
  assert.match(center, /await load\(true\)/)
  assert.match(detail, /server remains the source of truth/)
  assert.match(center, /mutationLock\.current/)
  assert.match(detail, /mutationLock\.current/)
  assert.match(image, /onError=\{\(\) => \{ if \(uri === motionUri\) setFailedMotion\(uri\); else setFailed\(true\) \}\}/)
  assert.match(image, /图片不可用/)
})
