import { useEffect, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'
import * as SecureStore from 'expo-secure-store'
import {
  getNotificationPermissionStatus,
  openSystemNotificationSettings,
  registerPushForCurrentUser,
  resolveExpoProjectId,
} from '@/src/features/push-notifications/device-registration'

const PROMPT_DEFERRED_KEY = 'ecfc_push_prompt_deferred'

export type NotificationPermissionState = 'granted' | 'denied' | 'undetermined' | 'unknown'

export async function readNotificationPermissionState(): Promise<NotificationPermissionState> {
  try {
    const permission = await getNotificationPermissionStatus()
    if (permission.granted) return 'granted'
    if (permission.status === 'undetermined' || permission.canAskAgain) return 'undetermined'
    return 'denied'
  } catch {
    return 'unknown'
  }
}

export function notificationPermissionLabel(state: NotificationPermissionState): string {
  switch (state) {
    case 'granted': return '已开启'
    case 'denied': return '已在系统设置中关闭'
    case 'undetermined': return '未开启'
    default: return '状态未知'
  }
}

export async function shouldPresentPermissionDialogOnce(): Promise<boolean> {
  try {
    const deferred = await SecureStore.getItemAsync(PROMPT_DEFERRED_KEY)
    if (deferred === 'YES') return false
    const state = await readNotificationPermissionState()
    return state === 'undetermined'
  } catch {
    return false
  }
}

export async function markPermissionDialogDeferred(): Promise<void> {
  await SecureStore.setItemAsync(PROMPT_DEFERRED_KEY, 'YES').catch(() => undefined)
}

export function NotificationPermissionDialog({ visible, onDone }: {
  visible: boolean
  onDone: () => void
}) {
  const theme = useAppTheme()
  if (!visible) return null
  const enable = async () => {
    const result = await registerPushForCurrentUser({ requestPermission: true })
    if (result.outcome === 'permission-denied') void openSystemNotificationSettings()
    onDone()
  }
  const defer = async () => {
    await markPermissionDialogDeferred()
    onDone()
  }
  return <Modal transparent animationType="fade" visible onRequestClose={() => void defer()}>
    <Pressable accessibilityRole="button" accessibilityLabel="关闭通知权限说明" onPress={() => void defer()} style={styles.backdrop}>
      <Pressable accessibilityViewIsModal onPress={(event) => event.stopPropagation()} style={[styles.dialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="push-permission-dialog">
        <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>开启消息通知</Text>
        <Text style={[styles.message, { color: theme.colors.textMuted }]}>开启后，即使没有打开私家E院，也可以及时收到私信、好友申请、顺大师及其他重要消息。</Text>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="暂不开启" onPress={() => void defer()} style={[styles.button, styles.secondaryButton, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]} testID="push-permission-defer">
            <Text style={[styles.buttonText, { color: theme.colors.text }]}>暂不开启</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="开启通知" onPress={() => void enable()} style={[styles.button, { backgroundColor: theme.colors.accent }]} testID="push-permission-enable">
            <Text style={[styles.buttonText, { color: theme.colors.mediaOverlayText }]}>开启通知</Text>
          </Pressable>
        </View>
      </Pressable>
    </Pressable>
  </Modal>
}

/** 「消息通知」 settings row: current permission state plus a system-settings entry. */
export function NotificationSettingsRow() {
  const theme = useAppTheme()
  const [state, setState] = useState<NotificationPermissionState>('unknown')
  const [busy, setBusy] = useState(false)
  // Permission can be granted while this build has no push credentials. Saying
  // "已开启" alone would claim delivery that cannot happen.
  const pushServiceConfigured = Boolean(resolveExpoProjectId())

  useEffect(() => {
    let active = true
    void readNotificationPermissionState().then((next) => {
      if (active) setState(next)
    })
    return () => {
      active = false
    }
  }, [])

  const onPress = async () => {
    if (busy) return
    setBusy(true)
    try {
      const current = await readNotificationPermissionState()
      if (current === 'undetermined') {
        const result = await registerPushForCurrentUser({ requestPermission: true })
        setState(result.outcome === 'registered' || result.outcome === 'error' ? 'granted' : result.outcome === 'permission-denied' ? 'denied' : current)
        if (result.outcome === 'permission-denied') await openSystemNotificationSettings()
        return
      }
      await openSystemNotificationSettings()
    } finally {
      setBusy(false)
    }
  }

  const stateLabel = state === 'granted' && !pushServiceConfigured
    ? '已开启（推送服务待配置）'
    : notificationPermissionLabel(state)

  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={`消息通知，${stateLabel}`}
    onPress={() => void onPress()}
    style={[styles.settingsRow, { borderBottomColor: theme.colors.border }]}
    testID="push-settings-row"
  >
    <View style={styles.settingsCopy}>
      <Text style={[styles.settingsTitle, { color: theme.colors.text }]}>消息通知</Text>
      <Text style={[styles.settingsDescription, { color: theme.colors.textMuted }]}>管理私信、好友申请与顺大师系统推送</Text>
    </View>
    <Text style={[styles.settingsState, { color: theme.colors.textMuted }]}>{busy ? '处理中…' : stateLabel}</Text>
    <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
  </Pressable>
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.45)' },
  dialog: { width: '100%', maxWidth: 400, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 20, gap: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  message: { fontSize: 13, lineHeight: 20 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  button: { minWidth: 104, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 8 },
  secondaryButton: { borderWidth: StyleSheet.hairlineWidth },
  buttonText: { fontSize: 14, fontWeight: '700' },
  settingsRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth, gap: 10 },
  settingsCopy: { flex: 1, gap: 3 },
  settingsTitle: { fontSize: 15, fontWeight: '600' },
  settingsDescription: { fontSize: 12 },
  settingsState: { fontSize: 12 },
  chevron: { fontSize: 24 },
})
