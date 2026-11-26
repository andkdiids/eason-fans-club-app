import { useCallback, useEffect, useState } from 'react'
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useAppTheme } from '@/src/theme'
import * as SecureStore from 'expo-secure-store'
import {
  openSystemNotificationSettings,
  pushPermissionContext,
  readNotificationPermissionSnapshot,
  registerPushForCurrentUser,
  resolveExpoProjectId,
  type PushRegistrationResult,
} from '@/src/features/push-notifications/device-registration'
import {
  permissionView,
  permissionViewLabel,
  type NotificationPermissionSnapshot,
  type NotificationPermissionView,
} from '@/src/features/push-notifications/permission-state'

const PROMPT_DEFERRED_KEY = 'ecfc_push_prompt_deferred'

export async function shouldPresentPermissionDialogOnce(): Promise<boolean> {
  try {
    const deferred = await SecureStore.getItemAsync(PROMPT_DEFERRED_KEY)
    if (deferred === 'YES') return false
    const snapshot = await readNotificationPermissionSnapshot()
    return permissionView(snapshot, pushPermissionContext()) === 'undetermined'
  } catch {
    return false
  }
}

export async function markPermissionDialogDeferred(): Promise<void> {
  await SecureStore.setItemAsync(PROMPT_DEFERRED_KEY, 'YES').catch(() => undefined)
}

function shortLabel(view: NotificationPermissionView, serviceConfigured: boolean): string {
  if (view === 'granted') return serviceConfigured ? '已开启' : '已开启（推送待配置）'
  if (view === 'undetermined') return '未开启'
  if (view === 'blocked') return '需系统设置'
  return '状态未知'
}

type DialogPhase = 'explain' | 'requesting' | 'granted' | 'granted-unconfigured' | 'denied' | 'blocked' | 'error'

function phaseFromResult(result: PushRegistrationResult): DialogPhase {
  if (result.permission?.granted) return result.serviceConfigured ? 'granted' : 'granted-unconfigured'
  if (result.outcome === 'permission-denied') return 'blocked'
  if (result.outcome === 'permission-undetermined') return 'denied'
  return 'error'
}

const PHASE_COPY: Record<DialogPhase, { title: string; message: string }> = {
  explain: {
    title: '开启消息通知',
    message: '开启后，即使没有打开私家E院，也可以及时收到私信、好友申请、顺大师及其他重要消息。',
  },
  requesting: {
    title: '等待系统确认',
    message: '请在 Android 系统弹窗中选择「允许」，授权结果以系统返回为准。',
  },
  granted: {
    title: '通知已开启',
    message: '系统已允许私家E院发送通知，私信、好友申请与顺大师消息会显示在通知栏。',
  },
  'granted-unconfigured': {
    title: '通知已开启',
    message: '系统已允许通知。当前安装包尚未配置推送服务，暂时只能收到打开 App 后的站内提醒。',
  },
  denied: {
    title: '通知未开启',
    message: '系统返回的结果是未授权。你可以再次点击开启，重新唤起系统授权窗口。',
  },
  blocked: {
    title: '需要前往系统设置',
    message: '系统已不再弹出授权窗口，请在系统设置中手动允许私家E院发送通知。',
  },
  error: {
    title: '暂时无法完成',
    message: '读取系统通知状态失败，请稍后重试。',
  },
}

/**
 * In-app explainer that hands off to the real Android permission dialog.
 *
 * The dialog is only an explanation: every phase after `explain` reflects the
 * OS answer from `registerPushForCurrentUser`, never the tap itself.
 */
export function NotificationPermissionDialog({ visible, onDone }: {
  visible: boolean
  onDone: () => void
}) {
  const theme = useAppTheme()
  const [phase, setPhase] = useState<DialogPhase>('explain')

  useEffect(() => {
    if (visible) setPhase('explain')
  }, [visible])

  if (!visible) return null

  const request = async () => {
    setPhase('requesting')
    const result = await registerPushForCurrentUser({ requestPermission: true })
    setPhase(phaseFromResult(result))
  }

  const enable = async () => {
    await request()
  }

  const defer = async () => {
    await markPermissionDialogDeferred()
    onDone()
  }

  const openSettings = async () => {
    await markPermissionDialogDeferred()
    await openSystemNotificationSettings()
    onDone()
  }

  const copy = PHASE_COPY[phase]
  const busy = phase === 'requesting'
  const primary = phase === 'explain'
    ? { label: '开启通知', action: enable, testID: 'push-permission-enable' }
    : phase === 'requesting'
      ? { label: '处理中…', action: async () => undefined, testID: 'push-permission-requesting' }
      : phase === 'denied'
        ? { label: '再次开启', action: request, testID: 'push-permission-retry' }
        : phase === 'blocked'
          ? { label: '前往系统设置', action: openSettings, testID: 'push-permission-settings' }
          : phase === 'error'
            ? { label: '重试', action: request, testID: 'push-permission-retry' }
            : { label: '知道了', action: async () => onDone(), testID: 'push-permission-done' }

  return <Modal transparent animationType="fade" visible onRequestClose={() => void defer()}>
    <Pressable accessibilityRole="button" accessibilityLabel="关闭通知权限说明" onPress={() => void defer()} style={styles.backdrop}>
      <Pressable accessibilityViewIsModal onPress={(event) => event.stopPropagation()} style={[styles.dialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="push-permission-dialog">
        <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>{copy.title}</Text>
        <Text style={[styles.message, { color: theme.colors.textMuted }]} testID="push-permission-message">{copy.message}</Text>
        <View style={styles.actions}>
          {phase === 'explain' || phase === 'denied' || phase === 'blocked'
            ? <Pressable accessibilityRole="button" accessibilityLabel="暂不开启" disabled={busy} onPress={() => void defer()} style={[styles.button, styles.secondaryButton, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]} testID="push-permission-defer">
              <Text style={[styles.buttonText, { color: theme.colors.text }]}>暂不开启</Text>
            </Pressable>
            : null}
          <Pressable accessibilityRole="button" accessibilityLabel={primary.label} disabled={busy} onPress={() => void primary.action()} style={[styles.button, { backgroundColor: theme.colors.accent, opacity: busy ? 0.6 : 1 }]} testID={primary.testID}>
            <Text style={[styles.buttonText, { color: theme.colors.mediaOverlayText }]}>{primary.label}</Text>
          </Pressable>
        </View>
      </Pressable>
    </Pressable>
  </Modal>
}

/**
 * 「消息通知」 settings entry. Shows the live OS state (re-read whenever the
 * screen regains focus or the app returns to the foreground, so a toggle in
 * system settings is reflected without a restart) and opens the status page.
 */
export function NotificationSettingsRow() {
  const theme = useAppTheme()
  const router = useRouter()
  const [snapshot, setSnapshot] = useState<NotificationPermissionSnapshot | null>(null)
  const [loaded, setLoaded] = useState(false)
  const serviceConfigured = Boolean(resolveExpoProjectId())

  const refresh = useCallback(async () => {
    const next = await readNotificationPermissionSnapshot()
    setSnapshot(next)
    setLoaded(true)
  }, [])

  useFocusEffect(useCallback(() => {
    void refresh()
    return undefined
  }, [refresh]))

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh()
    })
    return () => subscription.remove()
  }, [refresh])

  const view = permissionView(snapshot, pushPermissionContext())
  const stateLabel = loaded ? shortLabel(view, serviceConfigured) : '读取中…'

  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={`消息通知，${loaded ? permissionViewLabel(view) : '读取中'}`}
    onPress={() => router.push('/notification-settings')}
    style={[styles.settingsRow, { borderBottomColor: theme.colors.border }]}
    testID="push-settings-row"
  >
    <View style={styles.settingsCopy}>
      <Text style={[styles.settingsTitle, { color: theme.colors.text }]}>消息通知</Text>
      <Text style={[styles.settingsDescription, { color: theme.colors.textMuted }]}>管理私信、好友申请与顺大师系统推送</Text>
    </View>
    <Text style={[styles.settingsState, { color: theme.colors.textMuted }]}>{stateLabel}</Text>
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
