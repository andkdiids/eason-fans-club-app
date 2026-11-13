import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { activityRedemptionTokenFromScan, parseQrScanPayload } from '../src/lib/qr-scan-routing'
import { defaultRedemptionSelection, normalizeRedemptionSelection, redemptionConfirmationSnapshot } from '../src/lib/activity-redemption-selection'
import type { ActivityRedemptionEntitlement, ActivityRedemptionLookup } from '../src/api/activity-admin'

const token = 'a'.repeat(64)
const item = (type: ActivityRedemptionEntitlement['type'], id: string, extra = {}): ActivityRedemptionEntitlement => ({ type, id, title: id, subtitle: null, quantity: 1, status: 'PENDING', redeemable: true, selectable: true, defaultSelected: true, requires: [], blockedReason: null, redemptionState: null, prizeType: null, rewardType: null, lotteryTitle: null, wonAt: null, fulfillmentStatus: null, ...extra })
const lookup: ActivityRedemptionLookup = { token, activity: { id: 'activity-1', title: '院友活动', coverUrl: 'https://media.ecfc.fans/cover.jpg', startsAt: '2026-11-13T10:00:00Z', endsAt: null, locationName: '活动地点', locationAddress: '一楼' }, user: { uid: 8, nickname: '院友', avatarUrl: 'https://media.ecfc.fans/avatar.jpg' }, registration: { id: 'registration-1', status: 'ACTIVE', checkedInAt: null, verifiedAt: null }, entitlements: [item('ACTIVITY_REGISTRATION', 'registration-1'), item('MATERIAL', '应援物料', { quantity: 2 }), item('MATERIAL', '限定小卡'), item('LOTTERY_PRIZE', '中奖一', { prizeType: 'PHYSICAL', redeemable: false, redemptionState: 'WAITING_FOR_CHECK_IN' }), item('LOTTERY_PRIZE', '中奖二', { prizeType: 'VIRTUAL', selectable: false, redeemable: false, fulfillmentStatus: 'FULFILLED' })] }

test('both scanner entry points resolve trusted activity QR formats without losing user and post routing', () => {
  for (const input of [token, `https://ecfc.fans/activities/checkin/${token}`, `https://ecfc.fans/activities/checkin?token=${token}`, `ecfc://activities/checkin/${token}`]) {
    assert.equal(activityRedemptionTokenFromScan(input), token)
    assert.deepEqual(parseQrScanPayload(input), { kind: 'activity-redemption', token })
  }
  for (const input of [`https://evil.example/activities/checkin/${token}`, `http://ecfc.fans/activities/checkin/${token}`, `https://ecfc.fans/activities/checkin?token=${token}&token=${token}`, `https://ecfc.fans/activities/checkin/${token}?token=${token}`]) assert.equal(activityRedemptionTokenFromScan(input), null)
  assert.deepEqual(parseQrScanPayload('https://ecfc.fans/user/8'), { kind: 'user', uid: 8 })
  assert.deepEqual(parseQrScanPayload('ecfc://post/post-1'), { kind: 'post', postId: 'post-1' })
})

test('confirmation snapshot contains exactly selectable issued items and respects check-in dependency', () => {
  const selected = defaultRedemptionSelection(lookup)
  assert.equal(selected.length, 4)
  const withoutCheckin = normalizeRedemptionSelection(lookup, selected.filter((choice) => choice.type !== 'ACTIVITY_REGISTRATION'))
  assert.equal(withoutCheckin.some((choice) => choice.type === 'LOTTERY_PRIZE'), false)
  const snapshot = redemptionConfirmationSnapshot(lookup, selected)
  selected.length = 0
  assert.equal(snapshot.selection.length, 4)
  assert.equal(snapshot.items.find((value) => value.id === '应援物料')?.quantity, 2)
  assert.equal(snapshot.items.some((value) => value.id === '中奖二'), false)
})

test('lookup parser preserves server quantities and rejects missing or fabricated quantities', () => {
  const module = { exports: {} as Record<string, unknown> }
  const code = ts.transpileModule(readFileSync(path.join(process.cwd(), 'src/api/activity-admin.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  runInNewContext(code, { module, exports: module.exports, require: () => ({ ApiError: class extends Error { constructor(_status: number, _code: string, message: string) { super(message) } }, apiClient: {} }) })
  const parse = module.exports.parseActivityRedemptionLookup as (value: unknown) => ActivityRedemptionLookup
  const payload = { ok: true, scanOnly: true, ...lookup }
  assert.equal(parse(payload).entitlements[1].quantity, 2)
  for (const quantity of [undefined, 0, -1, 1.5, '2']) assert.throws(() => parse({ ...payload, entitlements: [{ ...lookup.entitlements[1], quantity }] }), /数量暂时无法读取/)
})

// Render the actual screen and components using host-shaped RN mocks; this
// exercises hooks, clicks and async state without claiming a device render.
function harness({ allowed = true, params = { scanToken: token } as { scanToken?: string }, data = lookup, lookupError = null as Error | null } = {}) {
  const installed = createRequire(import.meta.url)
  const React = installed('react')
  const renderer = installed('react-test-renderer')
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  let confirm: (...args: unknown[]) => Promise<unknown> = async () => ({ ok: true })
  const calls: unknown[][] = []
  const lookups: string[] = []
  const cache = new Map<string, { exports: Record<string, unknown> }>()
  const load = (filename: string): Record<string, unknown> => {
    const found = cache.get(filename)
    if (found) return found.exports
    const module = { exports: {} }
    cache.set(filename, module)
    const requireModule = (id: string): unknown => {
      if (id === 'react' || id === 'react/jsx-runtime') return installed(id)
      if (id === 'react-native') return { ActivityIndicator: 'ActivityIndicator', Image: 'Image', Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: (v: unknown) => v, hairlineWidth: 1, absoluteFill: {} }, useWindowDimensions: () => ({ width: 320, height: 640 }), AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, Linking: { openSettings() {} } }
      if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 24, bottom: 24, left: 0, right: 0 }) }
      if (id === 'react-native-svg') return { __esModule: true, default: 'Svg', Defs: 'Defs', LinearGradient: 'LinearGradient', Rect: 'Rect', Stop: 'Stop' }
      if (id === 'expo-router') return { useRouter: () => ({ back() {} }), useLocalSearchParams: () => params, useFocusEffect: (effect: () => void) => React.useEffect(effect, [effect]) }
      if (id === 'expo-camera') return { CameraView: 'CameraView', useCameraPermissions: () => [{ granted: true, canAskAgain: true }, () => {}] }
      if (id === '@/src/api/admin-center') return { adminCenterApi: { capabilities: async () => allowed ? [{ id: 'activities', available: true, scopes: ['activity_manage'] }] : [] } }
      if (id === '@/src/api/activity-admin') return { activityAdminApi: { lookup: async (value: string) => { lookups.push(value); if (lookupError) throw lookupError; return data }, confirm: (...args: unknown[]) => { calls.push(args); return confirm(...args) } } }
      if (id === '@/src/api/client') return { getUserFacingErrorMessage: (value: Error) => value.message }
      if (id === '@/src/components/Screen') return { Screen: ({ children }: { children: unknown }) => React.createElement('Screen', null, children) }
      if (id === '@/src/theme') return { useAppTheme: () => ({ colors: { background: '#fff', border: '#ddd', text: '#123', textMuted: '#456', accent: '#168', surface: '#fff' } }) }
      if (id.startsWith('@/')) {
        const base = path.join(process.cwd(), id.slice(2))
        return load(base + (id.includes('/components/') ? '.tsx' : '.ts'))
      }
      if (id.startsWith('.')) return load(path.resolve(path.dirname(filename), id) + '.ts')
      throw new Error('Unexpected test dependency ' + id)
    }
    const code = ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
    runInNewContext(code, { require: requireModule, module, exports: module.exports, __DEV__: false, console, URL })
    return module.exports
  }
  const Screen = load(path.join(process.cwd(), 'app/admin/activity-scanner.tsx')).default
  return { React, renderer, Screen, calls, lookups, setConfirm: (value: typeof confirm) => { confirm = value } }
}
const byId = (tree: any, id: string) => tree.root.findAll((node: any) => typeof node.type === 'string' && node.props.testID === id)[0]
const byLabel = (tree: any, label: string) => tree.root.findAll((node: any) => typeof node.type === 'string' && node.props.accessibilityLabel === label)[0]
const textIn = (tree: any) => tree.root.findAllByType('Text').map((node: any) => node.children.join('')).join('|')

test('ordinary user cannot resolve an activity token or issue a redemption', async () => {
  const h = harness({ allowed: false })
  let tree: any
  await h.renderer.act(async () => { tree = h.renderer.create(h.React.createElement(h.Screen)); await Promise.resolve() })
  assert.match(textIn(tree), /没有活动核销权限/)
  assert.equal(h.lookups.length, 0)
  assert.equal(h.calls.length, 0)
  await h.renderer.act(async () => tree.unmount())
})

test('activity-center camera resolves the same trusted token as profile entry and waits for backend review', async () => {
  const h = harness({ params: {} })
  let tree: any
  await h.renderer.act(async () => { tree = h.renderer.create(h.React.createElement(h.Screen)); await Promise.resolve() })
  assert.equal(h.lookups.length, 0)
  await h.renderer.act(async () => { tree.root.findByType('CameraView').props.onBarcodeScanned({ data: `https://ecfc.fans/activities/checkin/${token}` }); await Promise.resolve() })
  assert.deepEqual(h.lookups, [token])
  assert.ok(byId(tree, 'redemption-details'))
  assert.equal(h.calls.length, 0)
  await h.renderer.act(async () => tree.unmount())
})

test('a backend permission denial is displayed and never enters confirmation', async () => {
  const h = harness({ lookupError: new Error('无核销权限') })
  let tree: any
  await h.renderer.act(async () => { tree = h.renderer.create(h.React.createElement(h.Screen)); await Promise.resolve() })
  assert.match(textIn(tree), /无核销权限/)
  assert.equal(byId(tree, 'redemption-details'), undefined)
  assert.equal(h.calls.length, 0)
  await h.renderer.act(async () => tree.unmount())
})

test('real screen renders all entitlements, safely confirms a snapshot, blocks duplicate clicks and retries a network error', async () => {
  const h = harness()
  let tree: any
  await h.renderer.act(async () => { tree = h.renderer.create(h.React.createElement(h.Screen)); await Promise.resolve() })
  assert.deepEqual(h.lookups, [token])
  assert.match(textIn(tree), /应援物料/)
  assert.match(textIn(tree), /限定小卡/)
  assert.match(textIn(tree), /中奖一/)
  assert.match(textIn(tree), /中奖二/)
  assert.match(textIn(tree), /已发放/)
  assert.ok(byId(tree, 'redemption-details-scroll'))
  assert.equal(byId(tree, 'redemption-action-footer').props.style[1].paddingBottom, 24)
  await h.renderer.act(async () => byLabel(tree, '核对本次核销项目').props.onPress())
  assert.ok(byId(tree, 'redemption-confirmation-scroll'))
  assert.equal(byId(tree, 'redemption-confirmation').props.style[1].width, 288)
  assert.equal(byId(tree, 'redemption-confirmation').props.style[1].maxHeight, 560)
  let reject: (error: Error) => void = () => {}
  h.setConfirm(() => new Promise((_resolve, fail) => { reject = fail }))
  await h.renderer.act(async () => { const press = byId(tree, 'redemption-submit').props.onPress; press(); press() })
  assert.equal(h.calls.length, 1)
  assert.equal(byId(tree, 'redemption-submit').props.disabled, true)
  assert.deepEqual(JSON.parse(JSON.stringify(h.calls[0])), ['activity-1', token, defaultRedemptionSelection(lookup)])
  await h.renderer.act(async () => { reject(new Error('网络异常，请重试')); await Promise.resolve() })
  assert.match(textIn(tree), /网络异常，请重试/)
  assert.ok(byId(tree, 'redemption-details'))
  assert.equal(byId(tree, 'redemption-submit').props.disabled, false)
  h.setConfirm(async () => ({ ok: true }))
  await h.renderer.act(async () => { byId(tree, 'redemption-submit').props.onPress(); await Promise.resolve() })
  assert.equal(h.calls.length, 2)
  assert.match(textIn(tree), /核销成功/)
  await h.renderer.act(async () => tree.unmount())
})

test('empty real entitlement collections show no invented materials or prizes', async () => {
  const h = harness({ data: { ...lookup, entitlements: [lookup.entitlements[0]] } })
  let tree: any
  await h.renderer.act(async () => { tree = h.renderer.create(h.React.createElement(h.Screen)); await Promise.resolve() })
  assert.match(textIn(tree), /暂无可领取物料/)
  assert.match(textIn(tree), /未中奖/)
  await h.renderer.act(async () => tree.unmount())
})
