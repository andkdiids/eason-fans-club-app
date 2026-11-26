import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  consumePendingPushRoute,
  hasPendingPushRoute,
  navigatePushPayload,
  pushPayloadToNotification,
  resolvePushNavigation,
  stashPushNavigationForLogin,
  pushPayloadToNotification as payloadToNotification,
} from '@/src/features/push-notifications/push-deep-link'
import { channelForNotificationType } from '@/src/features/push-notifications/push-config'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('push payloads resolve through the existing guarded notification route resolver', () => {
  const dm = resolvePushNavigation({ type: 'MESSAGE', link: '/messages/abc123' })
  assert.ok(dm)
  assert.deepEqual(dm.route, { pathname: '/messages/[conversationId]', params: { conversationId: 'abc123' } })

  const letter = resolvePushNavigation({ type: 'SYSTEM', link: '/shun-master?record=abc123def&side=in&letter=1' })
  assert.ok(letter)
  assert.deepEqual(letter.route, { pathname: '/shun-master', params: { record: 'abc123def', side: 'in', letter: '1' } })

  const capture = resolvePushNavigation({ type: 'SYSTEM', link: '/shun-master?record=abc123def&side=out&captureLetter=1' })
  assert.ok(capture)
  assert.deepEqual(capture.route, { pathname: '/shun-master', params: { record: 'abc123def', side: 'out', captureLetter: '1' } })

  const friend = resolvePushNavigation({ type: 'FRIEND_REQUEST', link: '/friend-requests' })
  assert.ok(friend)
  assert.equal(friend.route, '/friend-requests')

  // Unsafe payloads never resolve.
  assert.equal(resolvePushNavigation({ link: 'https://evil.example/x' }), null)
  assert.equal(resolvePushNavigation({}), null)
  assert.equal(resolvePushNavigation({ link: '/shun-master?record=BAD!CHAR' }), null)
})

test('push payloads carry no sensitive content and reuse the notification id for read sync', () => {
  const notification = payloadToNotification({ type: 'FRIEND_REQUEST', link: '/friend-requests', notificationId: 'notif-1', key: 'friend-request:1' })
  assert.ok(notification)
  assert.equal(notification.id, 'notif-1')
  assert.equal(notification.title, '')
  assert.equal(notification.content, null)
  assert.equal(pushPayloadToNotification({ link: 'not-a-route' }), null)
})

test('unauthenticated taps stash the target once and login replays it exactly once', () => {
  assert.equal(hasPendingPushRoute(), false)
  const stashed = stashPushNavigationForLogin({ type: 'MESSAGE', link: '/messages/abc123' })
  assert.equal(stashed, true)
  assert.equal(hasPendingPushRoute(), true)
  const pending = consumePendingPushRoute()
  assert.ok(pending)
  assert.deepEqual(pending.route, { pathname: '/messages/[conversationId]', params: { conversationId: 'abc123' } })
  assert.equal(hasPendingPushRoute(), false)
  assert.equal(consumePendingPushRoute(), null)
})

test('authenticated tap navigation returns false for unsafe payloads and true for safe ones', () => {
  const navigated: unknown[] = []
  const navigate = (route: unknown) => navigated.push(route)
  assert.equal(navigatePushPayload({ link: 'javascript:alert(1)' }, navigate), false)
  assert.equal(navigatePushPayload({ link: '/messages/abc123', notificationId: 'notif-9' }, navigate), true)
  assert.deepEqual(navigated, [{ pathname: '/messages/[conversationId]', params: { conversationId: 'abc123' } }])
})

test('notification types map onto dedicated Android channels', () => {
  assert.equal(channelForNotificationType('MESSAGE'), 'ecfc-messages')
  assert.equal(channelForNotificationType('FRIEND_REQUEST'), 'ecfc-friends')
  assert.equal(channelForNotificationType('BADGE'), 'ecfc-games')
  assert.equal(channelForNotificationType('SYSTEM'), 'ecfc-system')
  assert.equal(channelForNotificationType(undefined), 'ecfc-system')
})

test('push registration reports unconfigured until the Expo/FCM credentials exist', () => {
  // No eas.projectId is shipped in app.json: the token path must refuse to
  // fake a registration instead of pretending remote push works. The system
  // permission request must still happen first — see push-permission-flow.
  const registration = read('src/features/push-notifications/device-registration.ts')
  assert.match(registration, /const projectId = resolveExpoProjectId\(\)\s*\n\s*if \(!projectId\) \{/)
  assert.match(registration, /outcome: 'unconfigured'/)
  const appJson = JSON.parse(read('app.json')).expo
  const plugin = appJson.plugins.find((entry: unknown) => Array.isArray(entry) && entry[0] === 'expo-notifications')
  assert.ok(plugin)
  assert.equal(plugin[1].mode, 'production')
  assert.equal(plugin[1].icon, './assets/images/android-icon-monochrome.png')
  assert.ok(appJson.android.permissions.includes('POST_NOTIFICATIONS'))
})

test('push wiring keeps token ownership server-side and never logs tokens', () => {
  const registration = read('src/features/push-notifications/device-registration.ts')
  assert.match(registration, /registerDevicePushToken\(\{/)
  assert.match(registration, /unregisterDevicePushToken\(token\)/)
  assert.doesNotMatch(registration, /console\.log\([^)]*token/)
  const api = read('src/api/push.ts')
  assert.match(api, /\/api\/mobile\/push\/tokens'/)
  assert.match(api, /\/api\/mobile\/push\/tokens\/unregister/)
  assert.match(api, /authenticated: true/)
})

test('root plumbing covers channels, auth-bound registration and cold-start deep links', () => {
  const root = read('src/features/push-notifications/PushNotificationRoot.tsx')
  assert.match(root, /setNotificationHandler/)
  assert.match(root, /ensureNotificationChannels\(\)/)
  assert.match(root, /registerPushForCurrentUser\(\)/)
  assert.match(root, /unregisterPushForCurrentUser\(\)/)
  assert.match(root, /useLastNotificationResponse/)
  assert.match(root, /stashPushNavigationForLogin/)
  assert.match(root, /replayPendingPushRoute/)
  const layout = read('app/_layout.tsx')
  assert.match(layout, /<PushNotificationRoot \/>/)
})

test('permission UX asks in context, never blocks usage, and offers a settings entry', () => {
  const ui = read('src/features/push-notifications/NotificationPermissionUI.tsx')
  assert.match(ui, /开启消息通知/)
  assert.match(ui, /开启后，即使没有打开私家E院/)
  assert.match(ui, /开启通知/)
  assert.match(ui, /暂不开启/)
  assert.match(ui, /PROMPT_DEFERRED_KEY/)
  const settings = read('app/profile-settings.tsx')
  assert.match(settings, /<NotificationSettingsRow \/>/)
  const notificationsPage = read('app/(tabs)/notifications.tsx')
  assert.match(notificationsPage, /NotificationPermissionDialog/)
  assert.match(notificationsPage, /shouldPresentPermissionDialogOnce/)
})

test('POST_NOTIFICATIONS and notification icon reach the Android manifest via the config plugin', () => {
  const appJson = read('app.json')
  assert.match(appJson, /expo-notifications/)
  assert.match(appJson, /android-icon-monochrome\.png/)
})

test('a build without push credentials never claims delivery is ready', () => {
  const service = read('src/features/push-notifications/service-status.ts')
  // Permission state alone is not proof of delivery: when the EAS project id is
  // absent, no Expo push token can be minted, so the status says so.
  assert.match(service, /title: '推送服务未配置'/)
  assert.match(service, /未包含推送配置/)
  const ui = read('src/features/push-notifications/NotificationPermissionUI.tsx')
  assert.match(ui, /已开启（推送待配置）/)
  assert.match(ui, /import \{[\s\S]*?resolveExpoProjectId,[\s\S]*?\} from '@\/src\/features\/push-notifications\/device-registration'/)
  const page = read('app/notification-settings.tsx')
  assert.match(page, /summarizePushService/)
  assert.match(page, /推送服务/)
})
