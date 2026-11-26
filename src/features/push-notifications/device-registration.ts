import * as Notifications from 'expo-notifications'
import Constants from 'expo-constants'
import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { registerDevicePushToken, unregisterDevicePushToken } from '@/src/api/push'
import { betaStorage } from '@/src/beta/storage'
import { PUSH_PROJECT_ID_STORAGE_KEY, NOTIFICATION_CHANNELS } from '@/src/features/push-notifications/push-config'

export type PushRegistrationOutcome =
  | 'registered'
  | 'permission-undetermined'
  | 'permission-denied'
  | 'unconfigured'
  | 'unavailable'
  | 'error'

export type PushRegistrationResult = {
  outcome: PushRegistrationOutcome
  token?: string
  detail?: string
}

const TOKEN_CACHE_KEY = PUSH_PROJECT_ID_STORAGE_KEY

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

/** Opens the Android system notification settings for this app (best effort). */
export async function openSystemNotificationSettings(): Promise<boolean> {
  if (Platform.OS === 'android') {
    const { Linking } = await import('react-native')
    try {
      Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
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
  const { Linking } = await import('react-native')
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
  return !status.granted && status.canAskAgain !== false && status.status === 'undetermined'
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

/**
 * Full registration for the current authenticated user: permission check,
 * token acquisition and server-side user/device association. Never throws —
 * push failures must not disturb the app session.
 */
export async function registerPushForCurrentUser(options: { requestPermission?: boolean } = {}): Promise<PushRegistrationResult> {
  const projectId = resolveExpoProjectId()
  if (!projectId) return { outcome: 'unconfigured', detail: 'EAS projectId missing' }
  try {
    let permission = await Notifications.getPermissionsAsync()
    if (!permission.granted && options.requestPermission) {
      permission = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
      })
    }
    if (!permission.granted) {
      return { outcome: permission.canAskAgain ? 'permission-undetermined' : 'permission-denied' }
    }
    const token = await acquireExpoPushToken(projectId)
    const installationId = await betaStorage.getInstallationId()
    const response = await registerDevicePushToken({
      expoPushToken: token,
      installationId: installationId || '',
      appVersion: currentAppVersion(),
      platform: Platform.OS === 'android' ? 'android' : 'ios',
    })
    if (!response || response.ok === false) return { outcome: 'error', token, detail: response?.code || 'REGISTER_FAILED' }
    return { outcome: 'registered', token }
  } catch (cause) {
    return { outcome: 'error', detail: cause instanceof Error ? cause.message : String(cause) }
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
