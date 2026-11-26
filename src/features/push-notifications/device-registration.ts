import * as Notifications from 'expo-notifications'
import Constants from 'expo-constants'
import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { registerDevicePushToken, unregisterDevicePushToken } from '@/src/api/push'
import { betaStorage } from '@/src/beta/storage'
import { PUSH_PROJECT_ID_STORAGE_KEY, NOTIFICATION_CHANNELS } from '@/src/features/push-notifications/push-config'
import {
  permissionView,
  shouldRequestSystemPermission,
  toPermissionSnapshot,
  type NotificationPermissionSnapshot,
  type PermissionContext,
} from '@/src/features/push-notifications/permission-state'

export type PushRegistrationOutcome =
  | 'registered'
  | 'permission-undetermined'
  | 'permission-denied'
  | 'unconfigured'
  | 'unavailable'
  | 'error'

export type PushRegistrationResult = {
  outcome: PushRegistrationOutcome
  /** The OS answer after the attempt — never inferred from the outcome. */
  permission: NotificationPermissionSnapshot | null
  /** True only when requestPermissionsAsync() was actually invoked. */
  requestAttempted: boolean
  /** True only when this build can mint an Expo push token. */
  serviceConfigured: boolean
  token?: string
  detail?: string
}

export type PushRegistrationDiagnostics = {
  outcome: PushRegistrationOutcome
  detail?: string
  at: string
  serviceConfigured: boolean
  permissionGranted: boolean
  appVersion: string
}

const TOKEN_CACHE_KEY = PUSH_PROJECT_ID_STORAGE_KEY
const DIAGNOSTICS_KEY = 'ecfc_push_last_registration'
const DIAGNOSTICS_DETAIL_MAX = 160

/**
 * Expo push service requires an EAS project id. When it is missing (e.g. the
 * Firebase/Expo push credentials have not been provisioned yet) registration
 * reports `unconfigured` instead of failing or faking success.
 */
export function resolveExpoProjectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined
  const projectId = extra?.eas?.projectId
  return typeof projectId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId) ? projectId : null
}

export function currentAppVersion(): string {
  return Constants.expoConfig?.version || 'unknown'
}

/** Platform facts used by the pure permission rules. */
export function pushPermissionContext(): PermissionContext {
  const apiLevel = Platform.OS === 'android' ? Number(Platform.Version) : null
  return { platform: Platform.OS, androidApiLevel: Number.isFinite(apiLevel as number) ? apiLevel : null }
}

/**
 * Creates the notification channels. Must run before any permission request on
 * Android: channels are what the tray uses once the user grants permission,
 * and on API < 33 they are the only per-category control the user has.
 */
export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return
  await Promise.all(NOTIFICATION_CHANNELS.map((channel) => Notifications.setNotificationChannelAsync(channel.id, {
    name: channel.name,
    description: channel.description,
    importance: channel.importance === 'HIGH' ? Notifications.AndroidImportance.HIGH : Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 220, 120, 220],
    lightColor: '#2F80C8',
    enableVibrate: true,
  }).catch(() => undefined)))
}

export async function getNotificationPermissionStatus(): Promise<Notifications.NotificationPermissionsStatus> {
  return Notifications.getPermissionsAsync()
}

export async function requestNotificationPermission(): Promise<Notifications.NotificationPermissionsStatus> {
  return Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  })
}

/**
 * Reads the real OS permission. Returns null when the read fails, so callers
 * can render "unknown" instead of guessing "not granted".
 */
export async function readNotificationPermissionSnapshot(): Promise<NotificationPermissionSnapshot | null> {
  try {
    return toPermissionSnapshot(await Notifications.getPermissionsAsync())
  } catch {
    return null
  }
}

export type EnsurePermissionResult = {
  snapshot: NotificationPermissionSnapshot | null
  requestAttempted: boolean
}

/**
 * The single entry point for permission acquisition:
 * channel → read → (request only when the OS can still show a dialog) → read.
 *
 * The read-back is what makes the result trustworthy: Android can resolve the
 * request promise with a stale value, and a denial may or may not allow a
 * second dialog, so the final answer always comes from getPermissionsAsync().
 */
export async function ensureNotificationPermission(options: { request?: boolean } = {}): Promise<EnsurePermissionResult> {
  await ensureNotificationChannels()
  const context = pushPermissionContext()
  const current = await readNotificationPermissionSnapshot()
  if (!options.request || !current) return { snapshot: current, requestAttempted: false }
  if (!shouldRequestSystemPermission(current, context)) return { snapshot: current, requestAttempted: false }
  try {
    await requestNotificationPermission()
  } catch {
    // A rejected request is not an authorization: fall through and re-read.
  }
  return { snapshot: await readNotificationPermissionSnapshot(), requestAttempted: true }
}

/** Opens the Android system notification settings for this app (best effort). */
export async function openSystemNotificationSettings(): Promise<boolean> {
  const { Linking } = await import('react-native')
  if (Platform.OS === 'android') {
    try {
      await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
        { key: 'android.provider.extra.APP_PACKAGE', value: 'fans.ecfc.app' },
      ])
      return true
    } catch {
      try {
        await Linking.openSettings()
        return true
      } catch {
        return false
      }
    }
  }
  try {
    await Linking.openURL('app-settings:')
    return true
  } catch {
    return false
  }
}

export function shouldPromptForNotificationPermission(status: Notifications.NotificationPermissionsStatus): boolean {
  // Only an undetermined status is a good prompt moment. Denied users keep
  // using the app and can re-enable from the settings screen.
  const snapshot = toPermissionSnapshot(status)
  if (!snapshot) return false
  return permissionView(snapshot, pushPermissionContext()) === 'undetermined' && snapshot.status === 'undetermined'
}

async function acquireExpoPushToken(projectId: string): Promise<string> {
  const existing = await SecureStore.getItemAsync(TOKEN_CACHE_KEY).catch(() => null)
  if (existing) {
    try {
      const token = await Notifications.getExpoPushTokenAsync({ projectId })
      if (token.data) {
        if (token.data !== existing) await SecureStore.setItemAsync(TOKEN_CACHE_KEY, token.data).catch(() => undefined)
        return token.data
      }
    } catch {
      // Fall through to a fresh attempt below.
    }
  }
  const token = await Notifications.getExpoPushTokenAsync({ projectId })
  if (!token.data) throw new Error('PUSH_TOKEN_EMPTY')
  await SecureStore.setItemAsync(TOKEN_CACHE_KEY, token.data).catch(() => undefined)
  return token.data
}

export async function hasCachedPushToken(): Promise<boolean> {
  const token = await SecureStore.getItemAsync(TOKEN_CACHE_KEY).catch(() => null)
  return Boolean(token)
}

async function rememberRegistration(result: PushRegistrationResult): Promise<void> {
  const record: PushRegistrationDiagnostics = {
    outcome: result.outcome,
    detail: result.detail ? result.detail.slice(0, DIAGNOSTICS_DETAIL_MAX) : undefined,
    at: new Date().toISOString(),
    serviceConfigured: result.serviceConfigured,
    permissionGranted: result.permission?.granted === true,
    appVersion: currentAppVersion(),
  }
  await SecureStore.setItemAsync(DIAGNOSTICS_KEY, JSON.stringify(record)).catch(() => undefined)
}

/** Last registration attempt, for the 「消息通知」 status page. */
export async function readLastRegistrationDiagnostics(): Promise<PushRegistrationDiagnostics | null> {
  try {
    const raw = await SecureStore.getItemAsync(DIAGNOSTICS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PushRegistrationDiagnostics
    if (!parsed || typeof parsed !== 'object' || typeof parsed.outcome !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

/**
 * Full registration for the current authenticated user.
 *
 * Permission comes first and is unconditional: the Android system dialog must
 * appear even on a build that cannot mint a token, otherwise the user taps
 * 「开启通知」 and nothing happens. Credentials are only consulted once the OS
 * has actually granted permission. Never throws — push failures must not
 * disturb the app session.
 */
export async function registerPushForCurrentUser(options: { requestPermission?: boolean } = {}): Promise<PushRegistrationResult> {
  const serviceConfigured = resolveExpoProjectId() !== null
  let permission: NotificationPermissionSnapshot | null = null
  let requestAttempted = false
  try {
    const ensured = await ensureNotificationPermission({ request: options.requestPermission === true })
    permission = ensured.snapshot
    requestAttempted = ensured.requestAttempted
  } catch (cause) {
    const result: PushRegistrationResult = {
      outcome: 'error',
      permission: null,
      requestAttempted: false,
      serviceConfigured,
      detail: cause instanceof Error ? cause.message : String(cause),
    }
    await rememberRegistration(result)
    return result
  }

  const context = pushPermissionContext()
  if (!permission || !permission.granted) {
    const view = permissionView(permission, context)
    const result: PushRegistrationResult = {
      outcome: view === 'blocked' ? 'permission-denied' : 'permission-undetermined',
      permission,
      requestAttempted,
      serviceConfigured,
      detail: view === 'unknown' ? 'PERMISSION_UNREADABLE' : undefined,
    }
    await rememberRegistration(result)
    return result
  }

  const projectId = resolveExpoProjectId()
  if (!projectId) {
    const result: PushRegistrationResult = {
      outcome: 'unconfigured',
      permission,
      requestAttempted,
      serviceConfigured: false,
      detail: 'EAS projectId missing',
    }
    await rememberRegistration(result)
    return result
  }

  try {
    const token = await acquireExpoPushToken(projectId)
    const installationId = await betaStorage.getInstallationId()
    const response = await registerDevicePushToken({
      expoPushToken: token,
      installationId: installationId || '',
      appVersion: currentAppVersion(),
      platform: Platform.OS === 'android' ? 'android' : 'ios',
    })
    if (!response || response.ok === false) {
      const result: PushRegistrationResult = {
        outcome: 'error',
        permission,
        requestAttempted,
        serviceConfigured,
        token,
        detail: response?.code || 'REGISTER_FAILED',
      }
      await rememberRegistration(result)
      return result
    }
    const result: PushRegistrationResult = { outcome: 'registered', permission, requestAttempted, serviceConfigured, token }
    await rememberRegistration(result)
    return result
  } catch (cause) {
    const result: PushRegistrationResult = {
      outcome: 'error',
      permission,
      requestAttempted,
      serviceConfigured,
      detail: cause instanceof Error ? cause.message : String(cause),
    }
    await rememberRegistration(result)
    return result
  }
}

/**
 * Removes the user association for this installation's token. Best effort:
 * the local token cache is cleared even when the server call fails.
 */
export async function unregisterPushForCurrentUser(): Promise<void> {
  const token = await SecureStore.getItemAsync(TOKEN_CACHE_KEY).catch(() => null)
  await SecureStore.deleteItemAsync(TOKEN_CACHE_KEY).catch(() => undefined)
  if (!token) return
  try {
    await unregisterDevicePushToken(token)
  } catch {
    // Server cleanup is best effort; the next registration rebinds anyway.
  }
}

export function expoPushConfigured(): boolean {
  return resolveExpoProjectId() !== null
}
