import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  ANDROID_NOTIFICATION_RUNTIME_API,
  permissionAction,
  permissionActionLabel,
  permissionView,
  permissionViewDescription,
  permissionViewLabel,
  requiresRuntimePermission,
  shouldRequestSystemPermission,
  toPermissionSnapshot,
  type PermissionContext,
} from '@/src/features/push-notifications/permission-state'
import { summarizePushService } from '@/src/features/push-notifications/service-status'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

const android13: PermissionContext = { platform: 'android', androidApiLevel: 33 }
const android12: PermissionContext = { platform: 'android', androidApiLevel: 32 }

test('expo permission shapes normalize without inventing a grant', () => {
  assert.deepEqual(toPermissionSnapshot({ status: 'granted', granted: true, canAskAgain: true }), { status: 'granted', granted: true, canAskAgain: true })
  assert.deepEqual(toPermissionSnapshot({ status: 'undetermined', granted: false, canAskAgain: true }), { status: 'undetermined', granted: false, canAskAgain: true })
  assert.deepEqual(toPermissionSnapshot({ status: 'denied', granted: false, canAskAgain: false }), { status: 'denied', granted: false, canAskAgain: false })
  // A missing `canAskAgain` must not be read as "never ask again".
  assert.equal(toPermissionSnapshot({ status: 'denied', granted: false })?.canAskAgain, true)
  // Unknown status degrades to undetermined but never to granted.
  assert.equal(toPermissionSnapshot({ status: 'weird', granted: false })?.granted, false)
  // A failed read stays unknown instead of pretending "not granted yet".
  assert.equal(toPermissionSnapshot(null), null)
  assert.equal(toPermissionSnapshot('granted'), null)
})

test('permission views follow the OS answer, including the settings-only case', () => {
  assert.equal(permissionView(null, android13), 'unknown')
  assert.equal(permissionView({ status: 'granted', granted: true, canAskAgain: true }, android13), 'granted')
  assert.equal(permissionView({ status: 'denied', granted: false, canAskAgain: true }, android13), 'undetermined')
  assert.equal(permissionView({ status: 'denied', granted: false, canAskAgain: false }, android13), 'blocked')
  assert.equal(permissionViewLabel('granted'), '系统通知已开启')
  assert.equal(permissionViewLabel('blocked'), '需要前往系统设置')
  assert.equal(permissionAction('undetermined'), 'request')
  assert.equal(permissionAction('blocked'), 'settings')
  assert.equal(permissionAction('granted'), 'settings')
  assert.equal(permissionAction('unknown'), 'refresh')
  assert.equal(permissionActionLabel('undetermined'), '开启通知')
  assert.equal(permissionActionLabel('blocked'), '前往系统设置')
  assert.match(permissionViewDescription('blocked'), /系统设置/)
})

test('Android 12 and below never get a request: only the settings toggle exists', () => {
  assert.equal(ANDROID_NOTIFICATION_RUNTIME_API, 33)
  assert.equal(requiresRuntimePermission(android12), false)
  assert.equal(requiresRuntimePermission(android13), true)
  assert.equal(requiresRuntimePermission({ platform: 'ios' }), true)
  // A disabled toggle on API 32 surfaces as "go to settings", not as a request.
  assert.equal(permissionView({ status: 'denied', granted: false, canAskAgain: true }, android12), 'blocked')
  assert.equal(shouldRequestSystemPermission({ status: 'denied', granted: false, canAskAgain: true }, android12), false)
  assert.equal(shouldRequestSystemPermission({ status: 'denied', granted: false, canAskAgain: true }, android13), true)
})

test('the request gate refuses to call requestPermissionsAsync when no dialog can appear', () => {
  assert.equal(shouldRequestSystemPermission({ status: 'granted', granted: true, canAskAgain: true }, android13), false)
  assert.equal(shouldRequestSystemPermission({ status: 'denied', granted: false, canAskAgain: false }, android13), false)
  assert.equal(shouldRequestSystemPermission({ status: 'undetermined', granted: false, canAskAgain: true }, android13), true)
})

test('registration asks the OS before it looks at push credentials', () => {
  const source = read('src/features/push-notifications/device-registration.ts')
  const permissionCall = source.search(/await ensureNotificationPermission\(/)
  const projectIdCheck = source.search(/const projectId = resolveExpoProjectId\(\)\s*\r?\n\s*if \(!projectId\)/)
  assert.ok(permissionCall > 0, 'registration must request permission')
  assert.ok(projectIdCheck > 0, 'registration still gates token minting on the project id')
  assert.ok(permissionCall < projectIdCheck, 'permission must be requested before the credential check')

  // The permission pipeline is channel → read → gated request → read-back.
  const ensure = source.slice(source.indexOf('export async function ensureNotificationPermission'), projectIdCheck)
  const channel = ensure.indexOf('await ensureNotificationChannels()')
  const readBack = ensure.indexOf('readNotificationPermissionSnapshot')
  const gate = ensure.indexOf('shouldRequestSystemPermission')
  const request = ensure.indexOf('await requestNotificationPermission()')
  assert.ok(channel > 0 && channel < readBack, 'channels are created before the permission read')
  assert.ok(readBack < gate && gate < request, 'the OS dialog is gated by the pure rules')
  assert.ok(ensure.lastIndexOf('readNotificationPermissionSnapshot') > request, 'the result is re-read from the OS')

  // Exactly one call site may reach expo's requestPermissionsAsync.
  assert.equal((source.match(/Notifications\.requestPermissionsAsync\(/g) || []).length, 1)
})

test('the in-app explainer hands off to the system dialog and reports the real result', () => {
  const ui = read('src/features/push-notifications/NotificationPermissionUI.tsx')
  assert.match(ui, /registerPushForCurrentUser\(\{ requestPermission: true \}\)/)
  assert.match(ui, /phaseFromResult/)
  // The old behaviour jumped straight into settings on a denial instead of
  // showing the OS result; that must not come back.
  assert.doesNotMatch(ui, /permission-denied'\) void openSystemNotificationSettings\(\)/)
  assert.match(ui, /push-permission-settings/)
  assert.match(ui, /需要前往系统设置/)
  const tab = read('app/(tabs)/notifications.tsx')
  assert.match(tab, /NotificationPermissionDialog/)
})

test('the notification status page re-reads the OS state after system settings', () => {
  const page = read('app/notification-settings.tsx')
  assert.match(page, /AppState\.addEventListener\('change'/)
  assert.match(page, /readNotificationPermissionSnapshot\(\)/)
  assert.match(page, /openSystemNotificationSettings\(\)/)
  assert.match(page, /summarizePushService/)
  assert.match(page, /notification-settings-system-state/)
  assert.match(page, /notification-settings-service-state/)
  const layout = read('app/_layout.tsx')
  assert.match(layout, /Stack\.Screen name="notification-settings"/)
  const settings = read('app/profile-settings.tsx')
  assert.match(settings, /<NotificationSettingsRow \/>/)
})

test('push service status only claims readiness with real registration evidence', () => {
  const unconfigured = summarizePushService({ serviceConfigured: false, diagnostics: null })
  assert.equal(unconfigured.state, 'unconfigured')
  assert.match(unconfigured.detail, /无法取得推送令牌/)
  // Even a granted permission does not upgrade a credential-less build.
  assert.equal(summarizePushService({
    serviceConfigured: false,
    diagnostics: { outcome: 'registered', at: new Date().toISOString(), serviceConfigured: false, permissionGranted: true, appVersion: 'x' },
  }).state, 'unconfigured')

  const ready = summarizePushService({
    serviceConfigured: true,
    diagnostics: { outcome: 'registered', at: new Date().toISOString(), serviceConfigured: true, permissionGranted: true, appVersion: 'x' },
  })
  assert.equal(ready.state, 'ready')

  const failed = summarizePushService({
    serviceConfigured: true,
    diagnostics: { outcome: 'error', detail: 'REGISTER_FAILED', at: new Date().toISOString(), serviceConfigured: true, permissionGranted: true, appVersion: 'x' },
  })
  assert.equal(failed.state, 'error')
  assert.match(failed.detail, /REGISTER_FAILED/)

  assert.equal(summarizePushService({ serviceConfigured: true, diagnostics: null }).state, 'pending')
})
