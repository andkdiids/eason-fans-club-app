import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { hasNativeAdminAccess } from '../src/lib/admin-access'
import type { MobileEcenterFeature } from '../src/lib/phase6a'

const read = (path: string) => readFileSync(path, 'utf8')
const sheet = read('src/components/EcenterSheet.tsx')
const home = read('app/(tabs)/home.tsx')
const tabBar = read('src/components/AppTabBar.tsx')
const admin = read('app/admin.tsx')
const adminGuard = read('src/components/useNativeAdminAccess.ts')
const root = read('app/_layout.tsx')

const adminFeature: MobileEcenterFeature = {
  featureKey: 'ADMIN', label: '后台管理', href: '/admin',
  requiresAdmin: true, isEnabled: true, showInCenter: true,
}

test('only a Server-filtered enabled administrator entry grants the native shell', () => {
  assert.equal(hasNativeAdminAccess([adminFeature]), true)
  assert.equal(hasNativeAdminAccess([]), false)
  assert.equal(hasNativeAdminAccess([{ ...adminFeature, requiresAdmin: false }]), false)
  assert.equal(hasNativeAdminAccess([{ ...adminFeature, isEnabled: false }]), false)
  assert.equal(hasNativeAdminAccess([{ ...adminFeature, showInCenter: false }]), false)
  assert.equal(hasNativeAdminAccess([{ ...adminFeature, featureKey: 'CREATE_POST' }]), false)
})

test('Ecenter closes before native admin navigation and never launches a browser', () => {
  assert.match(root, /<Stack.Screen name="admin" \/>/)
  assert.match(sheet, /if \(hasNativeAdminAccess\(features\) && feature\.featureKey === 'ADMIN' && !feature\.hidden\) \{\s*dismiss\(\)\s*router\.push\('\/admin'\)/)
  assert.doesNotMatch(sheet, /WebBrowser|Linking\.openURL|openBrowserAsync/)
  assert.match(sheet, /const dismiss = useCallback\(\(\) => \{\s*cancelAnimation\(translationY\)\s*setIsOpen\(false\)\s*setSnap\('closed'\)/)
})

test('direct native admin route fails closed, checks fresh authenticated permission, and has native Back', () => {
  assert.match(adminGuard, /status !== 'authenticated'/)
  assert.match(adminGuard, /ecenterApi\.list\(\)/)
  assert.match(adminGuard, /hasNativeAdminAccess\(features\) \? 'allowed' : 'denied'/)
  assert.match(adminGuard, /checked\?\.userId === userId/)
  assert.match(admin, /useNativeAdminAccess\(\)/)
  assert.match(admin, /access === 'denied'.*无权访问后台管理/)
  assert.match(admin, /router\.canGoBack\(\)\) router\.back\(\)/)
  assert.match(admin, /router\.replace\('\/\(tabs\)\/home'\)/)
  assert.doesNotMatch(admin, /WebView|WebBrowser|Linking\.openURL/)
  assert.match(admin, /当前账号没有已授权的后台模块/)
})

test('Home focus owns sheet visibility and tab departure dismisses it without unmounting cached icons', () => {
  assert.match(home, /useFocusEffect\(useCallback\(\(\) => \{\s*setHomeFocused\(true\)/)
  assert.match(home, /setHomeFocused\(false\)\s*setAccountMenu\(false\)\s*setAccountSwitcher\(false\)\s*dismissEcenter\(\)/)
  assert.match(sheet, /const visible = homeFocused && isOpen/)
  assert.match(sheet, /pointerEvents=\{visible \? 'box-none' : 'none'\}/)
  assert.match(sheet, /!visible && styles\.inactive/)
  assert.match(tabBar, /!active && routeName !== 'home'\) dismiss\(\)/)
  assert.match(sheet, /\{children\}<EcenterSheet \/>/)
  assert.match(sheet, /const FeatureIcon = memo\(function FeatureIcon/)
})

test('accepted Ecenter geometry and icon spacing remain intact', () => {
  assert.match(sheet, /const ECENTER_MAX_VISIBLE_FRACTION = 0\.75/)
  assert.match(sheet, /index \+= 3/)
  assert.match(sheet, /entryIcon: \{ width: 36, height: 36/)
  assert.match(sheet, /iconGlyph: \{ width: 32, height: 32/)
  assert.match(sheet, /entryPress: \{ height: 78, paddingVertical: 3, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', gap: 1/)
  assert.match(sheet, /entryLabel: \{ width: '100%', height: 35, paddingTop: 3/)
})
