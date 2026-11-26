/**
 * Pure notification-permission state machine shared by the in-app explainer,
 * the settings entry and the 「消息通知」 status page.
 *
 * Deliberately free of expo/react-native imports so the rules can be unit
 * tested in node, and so callers never derive "granted" from anything other
 * than the OS answer.
 */

export type NotificationPermissionStatus = 'granted' | 'denied' | 'undetermined'

export type NotificationPermissionSnapshot = {
  status: NotificationPermissionStatus
  granted: boolean
  canAskAgain: boolean
}

/** Platform facts the OS rules depend on. */
export type PermissionContext = {
  platform: string
  androidApiLevel?: number | null
}

export type NotificationPermissionView = 'granted' | 'undetermined' | 'blocked' | 'unknown'

export type PermissionAction = 'request' | 'settings' | 'refresh'

/** Android 13 (API 33) introduced the POST_NOTIFICATIONS runtime permission. */
export const ANDROID_NOTIFICATION_RUNTIME_API = 33

const KNOWN_STATUSES: readonly NotificationPermissionStatus[] = ['granted', 'denied', 'undetermined']

function normalizeStatus(value: unknown): NotificationPermissionStatus {
  return KNOWN_STATUSES.includes(value as NotificationPermissionStatus)
    ? value as NotificationPermissionStatus
    : 'undetermined'
}

/**
 * Normalizes the shape returned by expo-notifications. Returns `null` when the
 * OS answer is missing entirely, which is the only source of the `unknown`
 * view — a failed read must never be mistaken for "not granted yet".
 */
export function toPermissionSnapshot(raw: unknown): NotificationPermissionSnapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as { status?: unknown; granted?: unknown; canAskAgain?: unknown }
  const status = normalizeStatus(value.status)
  return {
    status,
    granted: value.granted === true || status === 'granted',
    canAskAgain: value.canAskAgain !== false,
  }
}

/** True when the platform can still show its own permission dialog. */
export function requiresRuntimePermission(context: PermissionContext): boolean {
  if (context.platform !== 'android') return true
  const apiLevel = typeof context.androidApiLevel === 'number' ? context.androidApiLevel : Number(context.androidApiLevel)
  if (!Number.isFinite(apiLevel) || apiLevel <= 0) return true
  // Android 12 and below have no runtime notification permission: the user can
  // only toggle notifications in system settings, so the dialog never appears.
  return apiLevel >= ANDROID_NOTIFICATION_RUNTIME_API
}

export function permissionView(
  snapshot: NotificationPermissionSnapshot | null | undefined,
  context: PermissionContext,
): NotificationPermissionView {
  if (!snapshot) return 'unknown'
  if (snapshot.granted) return 'granted'
  if (!requiresRuntimePermission(context)) return 'blocked'
  // canAskAgain === false means the OS will swallow the next request without
  // any dialog, so the only honest path is the system settings page.
  return snapshot.canAskAgain ? 'undetermined' : 'blocked'
}

/**
 * Whether calling requestPermissionsAsync() can produce a real system dialog.
 * Never call it when this returns false — the promise would resolve as denied
 * with no UI and the app would look broken.
 */
export function shouldRequestSystemPermission(
  snapshot: NotificationPermissionSnapshot,
  context: PermissionContext,
): boolean {
  if (snapshot.granted) return false
  if (!requiresRuntimePermission(context)) return false
  if (snapshot.canAskAgain === false) return false
  return true
}

export function permissionViewLabel(view: NotificationPermissionView): string {
  switch (view) {
    case 'granted': return '系统通知已开启'
    case 'undetermined': return '系统通知未开启'
    case 'blocked': return '需要前往系统设置'
    default: return '状态未知'
  }
}

export function permissionViewDescription(view: NotificationPermissionView): string {
  switch (view) {
    case 'granted': return '系统已允许私家E院发送通知。'
    case 'undetermined': return '尚未授权，点击后将弹出 Android 系统授权窗口。'
    case 'blocked': return '系统已不再弹出授权窗口，请在系统设置中手动开启通知。'
    default: return '暂时无法读取系统通知状态，请重新检查。'
  }
}

export function permissionAction(view: NotificationPermissionView): PermissionAction {
  switch (view) {
    case 'undetermined': return 'request'
    case 'granted':
    case 'blocked': return 'settings'
    default: return 'refresh'
  }
}

export function permissionActionLabel(view: NotificationPermissionView): string {
  switch (permissionAction(view)) {
    case 'request': return '开启通知'
    case 'settings': return '前往系统设置'
    default: return '重新检查'
  }
}
