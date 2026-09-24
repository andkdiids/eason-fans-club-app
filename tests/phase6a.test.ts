import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  ECENTER_NATIVE_ROUTES,
  PHASE6A_TAB_ORDER,
  classifyEcenterFeature,
  normalizeHomeReadOnlySnapshot,
} from '@/src/lib/phase6a'

test('Phase 6A bottom navigation has the fixed five-item order', () => {
  assert.deepEqual([...PHASE6A_TAB_ORDER], ['EasMusic', 'E院广场', '首页', '活跃症', '我的'])
})

test('E院中心 classifies native, route-correction, deferred and admin entries', () => {
  assert.equal(classifyEcenterFeature({ featureKey: 'CHECKIN', label: '每日挂号', href: '/checkin' }), 'native')
  assert.equal(classifyEcenterFeature({ featureKey: 'DAILY_PRESCRIPTION', label: '每日处方', href: '/games/daily-prescription' }), 'route-correction')
  assert.equal(classifyEcenterFeature({ featureKey: 'ANYWHERE_DOOR', label: '随意门', href: '/anywhere-door' }), 'deferred')
  assert.equal(classifyEcenterFeature({ featureKey: 'ADMIN', label: '后台管理', href: '/admin', requiresAdmin: true }), 'admin-only')
  assert.equal(ECENTER_NATIVE_ROUTES.DAILY_PRESCRIPTION, '/prescription-history')
})

test('home adapter preserves real numbers and does not invent missing stats', () => {
  assert.deepEqual(normalizeHomeReadOnlySnapshot({ ok: true, data: {
    siteStats: { memberCount: 1234, todayCheckIns: 56, todayBirthdays: 7 },
    anywhereDoor: { id: 'post-1', authorUsername: 'easonfansclub', title: '最新动态', publishedAt: '2026-09-22T00:00:00.000Z', href: '/anywhere-door/post-1' },
  } }), {
    memberCount: 1234,
    todayCheckIns: 56,
    todayBirthdays: 7,
    anywhereDoor: { id: 'post-1', authorUsername: 'easonfansclub', title: '最新动态', publishedAt: '2026-09-22T00:00:00.000Z', href: '/anywhere-door/post-1' },
  })
  assert.equal(normalizeHomeReadOnlySnapshot({ siteStats: {} }).memberCount, null)
  assert.equal(normalizeHomeReadOnlySnapshot({ ok: false, data: { siteStats: { memberCount: 99 } } }).memberCount, null)
})

test('home surface only declares read-only data requests', async () => {
  const source = await readFile('app/(tabs)/home.tsx', 'utf8')
  assert.match(source, /homeApi\.get\(\)/)
  assert.match(source, /checkinApi\.status\(\)/)
  assert.match(source, /prescriptionApi\.status\(\)/)
  assert.doesNotMatch(source, /checkinApi\.create|prescriptionApi\.draw|\.post\(/)
})

test('center is an interactive pan sheet and supports Android back close', async () => {
  const source = await readFile('src/components/EcenterSheet.tsx', 'utf8')
  assert.match(source, /export type EcenterSnap = 'closed' \| 'half' \| 'full'/)
  assert.match(source, /BackHandler\.addEventListener\('hardwareBackPress'/)
  assert.match(source, /Gesture\.Pan\(\)/)
  assert.match(source, /translationY\.value = withSpring/)
  assert.doesNotMatch(source, /<Modal/)
  assert.match(source, /testID="e-center-close"/)
  assert.match(source, /testID="e-center-sheet"/)
})

test('Beta Gate remains outside the authenticated shell', async () => {
  const source = await readFile('app/_layout.tsx', 'utf8')
  assert.match(source, /function BetaAwareRoot/)
  assert.match(source, /return <BetaGateScreen \/>/)
  assert.match(source, /<AuthProvider>/)
})
test('My page remains the existing FullProfileView surface', async () => {
  const source = await readFile('app/(tabs)/profile.tsx', 'utf8')
  assert.match(source, /FullProfileView/)
  assert.doesNotMatch(source, /E院数据|E院中心|HomeScreen/)
})
