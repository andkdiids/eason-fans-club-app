import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  ECENTER_NATIVE_ROUTES,
  PHASE6A_TAB_ORDER,
  classifyEcenterFeature,
  getEcenterRoute,
  includeRequiredMobileEcenterFeatures,
  normalizeHomeReadOnlySnapshot,
} from '@/src/lib/phase6a'

test('Phase 6A bottom navigation has the fixed five-item order', () => {
  assert.deepEqual([...PHASE6A_TAB_ORDER], ['EasMusic', 'E院广场', '首页', '活跃症', '我的'])
})

test('E院中心 classifies native, route-correction, deferred and admin entries', () => {
  assert.equal(classifyEcenterFeature({ featureKey: 'CHECKIN', label: '每日挂号', href: '/checkin' }), 'native')
  assert.equal(classifyEcenterFeature({ featureKey: 'DAILY_PRESCRIPTION', label: '每日处方', href: '/games/daily-prescription' }), 'route-correction')
  assert.equal(classifyEcenterFeature({ featureKey: 'ANGEL_GIFT', label: '天使的礼物', href: '/angel-gift' }), 'native')
  assert.equal(ECENTER_NATIVE_ROUTES.ANGEL_GIFT, '/angel-gift')
  assert.equal(classifyEcenterFeature({ featureKey: 'ANYWHERE_DOOR', label: '随意门', href: '/anywhere-door' }), 'native')
  assert.equal(classifyEcenterFeature({ featureKey: 'ADMIN', label: '后台管理', href: '/admin', requiresAdmin: true }), 'admin-only')
  assert.equal(ECENTER_NATIVE_ROUTES.DAILY_PRESCRIPTION, '/daily-prescription')
  assert.equal(ECENTER_NATIVE_ROUTES.CANTONESE, '/cantonese')
  assert.equal(ECENTER_NATIVE_ROUTES.ACTIVITY_CENTER, '/event-center')
  assert.equal(ECENTER_NATIVE_ROUTES.MATERIAL_REDEMPTIONS, '/material-redemptions')
  assert.equal(ECENTER_NATIVE_ROUTES.STICKERS, '/stickers')
  assert.equal(ECENTER_NATIVE_ROUTES.BEETHOVEN, '/beethoven')
  assert.equal(ECENTER_NATIVE_ROUTES.STUDIO, '/beethoven')
})

test('E院中心 keeps every planned entry visible without inventing unsupported routes', () => {
  const features = includeRequiredMobileEcenterFeatures([
    { featureKey: 'CHECKIN', label: '每日挂号', href: '/checkin', isEnabled: true },
  ])
  const keys = new Set(features.map((feature) => feature.featureKey))
  for (const key of ['CREATE_POST', 'CHECKIN', 'DAILY_PRESCRIPTION', 'MATERIAL_REDEMPTIONS', 'SALON', 'ANYWHERE_DOOR', 'CLINIC', 'ENTERTAINMENT', 'BADGE_MUSEUM', 'RATINGS', 'ACTIVITY_CENTER', 'STICKERS', 'FEEDBACK', 'TODAY', 'STUDIO', 'ANGEL_GIFT', 'CANTONESE']) {
    assert.equal(keys.has(key), true, `${key} entry is present`)
  }
  assert.equal(keys.has('ADMIN'), false, 'admin row must only come from the authenticated server-filtered list')
  assert.equal(new Set(features.map((feature) => feature.featureKey)).size, features.length, 'no duplicate entries')
  assert.equal(features.filter((feature) => feature.featureKey === 'CHECKIN').length, 1)
  assert.equal(features.find((feature) => feature.featureKey === 'CANTONESE')?.label, '番茄酱牛腩面不吃辣')
  assert.equal(features.find((feature) => feature.featureKey === 'CANTONESE')?.editable, false)
  assert.equal(features.find((feature) => feature.featureKey === 'MATERIAL_REDEMPTIONS')?.label, '还有什么可以送给你')
  for (const [key, route] of [['SALON','/salon'],['TODAY','/today'],['RATINGS','/ratings']] as const) {
    assert.equal(classifyEcenterFeature(features.find((feature) => feature.featureKey === key)!), 'native')
    assert.equal(getEcenterRoute(features.find((feature) => feature.featureKey === key)!), route)
  }
  assert.equal(getEcenterRoute(features.find((feature) => feature.featureKey === 'CANTONESE')!), '/cantonese')
  assert.equal(getEcenterRoute(features.find((feature) => feature.featureKey === 'ANGEL_GIFT')!), '/angel-gift')
  assert.equal(getEcenterRoute(features.find((feature) => feature.featureKey === 'MATERIAL_REDEMPTIONS')!), '/material-redemptions')
  assert.equal(features.find((feature) => feature.featureKey === 'SALON')?.href, '/salon')
  assert.equal(features.find((feature) => feature.featureKey === 'ACTIVITY_CENTER')?.href, '/event-center')
  assert.equal(ECENTER_NATIVE_ROUTES.STUDIO, '/beethoven')
})

test('E院中心 preserves only server-authorized admin rows and canonicalizes old aliases', () => {
  const features = includeRequiredMobileEcenterFeatures([
    { featureKey: 'ADMIN', label: '后台管理', href: '/admin', requiresAdmin: true, isEnabled: true },
    { featureKey: 'CANTONESE', label: '粤语学习', href: '/old-cantonese', isEnabled: true },
    { featureKey: 'BEETHOVEN', label: '贝多芬与我', href: '/studio', isEnabled: true },
    { featureKey: 'STUDIO', label: '贝多芬与我', href: '/studio', isEnabled: true },
  ])
  assert.equal(features.filter((feature) => feature.featureKey === 'ADMIN').length, 1)
  assert.equal(features.find((feature) => feature.featureKey === 'ADMIN')?.requiresAdmin, true)
  assert.equal(features.find((feature) => feature.featureKey === 'CANTONESE')?.label, '番茄酱牛腩面不吃辣')
  assert.equal(features.find((feature) => feature.featureKey === 'CANTONESE')?.href, '/cantonese')
  assert.equal(features.filter((feature) => ['BEETHOVEN', 'STUDIO'].includes(feature.featureKey)).length, 1)
  assert.equal(new Set(features.map((feature) => feature.featureKey)).size, features.length)
})

test('Home exposes a direct E院中心 sheet trigger while preserving the five-tab shell', async () => {
  const source = await readFile('app/(tabs)/home.tsx', 'utf8')
  assert.match(source, /useEcenterCenter\(\)/)
  assert.match(source, /accessibilityRole="button" onPress=\{openEcenter\}/)
  assert.match(source, /testID="home-ecenter-open"/)
})

test('home adapter preserves real numbers and does not invent missing stats', () => {
  assert.deepEqual(normalizeHomeReadOnlySnapshot({ ok: true, data: {
    siteStats: { memberCount: 1234, todayCheckIns: 56, todayBirthdays: 7 },
    dailyPrescriptionReward: 18,
    anywhereDoor: { id: 'post-1', authorUsername: 'easonfansclub', title: '最新动态', publishedAt: '2026-09-22T00:00:00.000Z', href: '/anywhere-door/post-1' },
  } }), {
    memberCount: 1234,
    todayCheckIns: 56,
    todayBirthdays: 7,
    dailyPrescriptionReward: 18,
    anywhereDoor: { id: 'post-1', authorUsername: 'easonfansclub', title: '最新动态', publishedAt: '2026-09-22T00:00:00.000Z', href: '/anywhere-door/post-1' },
  })
  assert.equal(normalizeHomeReadOnlySnapshot({ siteStats: {} }).memberCount, null)
  assert.equal(normalizeHomeReadOnlySnapshot({ siteStats: null, todayCheckInCount: 0 }).todayCheckIns, null)
  assert.equal(normalizeHomeReadOnlySnapshot({ siteStats: { todayBirthdays: 0 } }).todayBirthdays, 0)
  assert.equal(normalizeHomeReadOnlySnapshot({ dailyPrescriptionReward: null }).dailyPrescriptionReward, null)
  assert.equal(normalizeHomeReadOnlySnapshot({ dailyPrescriptionReward: -3 }).dailyPrescriptionReward, null)
  assert.equal(normalizeHomeReadOnlySnapshot({ dailyPrescriptionReward: 2.7 }).dailyPrescriptionReward, null)
  assert.equal(normalizeHomeReadOnlySnapshot({ ok: false, data: { siteStats: { memberCount: 99 } } }).memberCount, null)
})

test('home uses the read-only cache and routes daily actions to dedicated mutation screens', async () => {
  const source = await readFile('app/(tabs)/home.tsx', 'utf8')
  assert.match(source, /displayReadCache\.read\(dailyDisplayKey\('home'\), homeApi\.get, 30_000, refresh\)/)
  assert.match(source, /displayReadCache\.read\(dailyDisplayKey\('checkin'\), checkinApi\.status, 0, true\)/)
  assert.match(source, /displayReadCache\.read\(dailyDisplayKey\('prescription'\), prescriptionApi\.status, 0, true\)/)
  assert.match(source, /displayReadCache\.read\(dailyDisplayKey\('points'\), pointsApi\.today, 0, true\)/)
  assert.doesNotMatch(source, /checkinApi\.create\(|prescriptionApi\.draw\(/)
  const checkin = await readFile('app/checkin.tsx', 'utf8')
  const prescription = await readFile('app/daily-prescription.tsx', 'utf8')
  assert.match(checkin, /mutationLock\.current = true[\s\S]*?await checkinApi\.create\(/)
  assert.match(prescription, /mutationLock\.current = true[\s\S]*?await prescriptionApi\.draw\(\)/)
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
