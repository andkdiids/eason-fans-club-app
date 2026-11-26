import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'
import {
  currentAppVersion,
  hasCachedPushToken,
  openSystemNotificationSettings,
  pushPermissionContext,
  readLastRegistrationDiagnostics,
  readNotificationPermissionSnapshot,
  registerPushForCurrentUser,
  resolveExpoProjectId,
  type PushRegistrationDiagnostics,
} from '@/src/features/push-notifications/device-registration'
import {
  permissionAction,
  permissionActionLabel,
  permissionView,
  permissionViewDescription,
  permissionViewLabel,
  type NotificationPermissionSnapshot,
} from '@/src/features/push-notifications/permission-state'
import { PUSH_OUTCOME_LABEL, summarizePushService } from '@/src/features/push-notifications/service-status'

export default function NotificationSettingsScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const [snapshot, setSnapshot] = useState<NotificationPermissionSnapshot | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [diagnostics, setDiagnostics] = useState<PushRegistrationDiagnostics | null>(null)
  const [tokenCached, setTokenCached] = useState(false)
  const [busy, setBusy] = useState(false)
  const pendingSettingsReturn = useRef(false)
  const serviceConfigured = Boolean(resolveExpoProjectId())

  const refresh = useCallback(async () => {
    const [nextSnapshot, nextDiagnostics, nextTokenCached] = await Promise.all([
      readNotificationPermissionSnapshot(),
      readLastRegistrationDiagnostics(),
      hasCachedPushToken(),
    ])
    setSnapshot(nextSnapshot)
    setDiagnostics(nextDiagnostics)
    setTokenCached(nextTokenCached)
    setLoaded(true)
  }, [])

  useFocusEffect(useCallback(() => {
    void refresh()
    return undefined
  }, [refresh]))

  // Returning from system settings must re-read the real OS state instead of
  // trusting whatever was cached when the screen was opened.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      void (async () => {
        await refresh()
        if (!pendingSettingsReturn.current) return
        pendingSettingsReturn.current = false
        const current = await readNotificationPermissionSnapshot()
        if (!current?.granted || !serviceConfigured) return
        await registerPushForCurrentUser()
        await refresh()
      })()
    })
    return () => subscription.remove()
  }, [refresh, serviceConfigured])

  const view = permissionView(snapshot, pushPermissionContext())
  const action = permissionAction(view)
  const service = summarizePushService({ serviceConfigured, diagnostics })

  const runAction = async () => {
    if (busy) return
    if (action === 'settings') {
      pendingSettingsReturn.current = true
      await openSystemNotificationSettings()
      return
    }
    if (action === 'refresh') {
      setBusy(true)
      try {
        await refresh()
      } finally {
        setBusy(false)
      }
      return
    }
    setBusy(true)
    try {
      await registerPushForCurrentUser({ requestPermission: true })
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  const registeredAt = diagnostics?.at ? new Date(diagnostics.at) : null
  const registeredAtLabel = registeredAt && !Number.isNaN(registeredAt.getTime())
    ? registeredAt.toLocaleString('zh-CN', { hour12: false })
    : null

  return <Screen>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回设置" hitSlop={8} onPress={() => router.back()} style={styles.headerButton}><Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text></Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>消息通知</Text>
        <View style={styles.headerButton} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="notification-settings-system">
          <Text style={[styles.cardLabel, { color: theme.colors.textMuted }]}>系统通知</Text>
          <Text style={[styles.cardTitle, { color: theme.colors.text }]} testID="notification-settings-system-state">
            {loaded ? permissionViewLabel(view) : '正在读取…'}
          </Text>
          <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>{permissionViewDescription(view)}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={permissionActionLabel(view)}
            disabled={busy || !loaded}
            onPress={() => void runAction()}
            style={[styles.actionButton, { backgroundColor: theme.colors.accent, opacity: busy || !loaded ? 0.6 : 1 }]}
            testID="notification-settings-action"
          >
            <Text style={[styles.actionText, { color: theme.colors.mediaOverlayText }]}>{busy ? '处理中…' : permissionActionLabel(view)}</Text>
          </Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="notification-settings-service">
          <Text style={[styles.cardLabel, { color: theme.colors.textMuted }]}>推送服务</Text>
          <Text style={[styles.cardTitle, { color: service.state === 'error' ? theme.colors.danger : theme.colors.text }]} testID="notification-settings-service-state">
            {service.title}
          </Text>
          <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>{service.detail}</Text>
          <View style={styles.metaList}>
            <Text style={[styles.metaRow, { color: theme.colors.textMuted }]}>推送凭据：{serviceConfigured ? '已包含' : '缺失'}</Text>
            <Text style={[styles.metaRow, { color: theme.colors.textMuted }]}>本机推送令牌：{tokenCached ? '已缓存' : '无'}</Text>
            <Text style={[styles.metaRow, { color: theme.colors.textMuted }]}>最近注册结果：{diagnostics ? (PUSH_OUTCOME_LABEL[diagnostics.outcome] || diagnostics.outcome) : '尚未注册'}</Text>
            {registeredAtLabel ? <Text style={[styles.metaRow, { color: theme.colors.textMuted }]}>最近注册时间：{registeredAtLabel}</Text> : null}
            <Text style={[styles.metaRow, { color: theme.colors.textMuted }]}>当前版本：{currentAppVersion()}</Text>
          </View>
        </View>

        <Text style={[styles.note, { color: theme.colors.textMuted }]}>
          系统是否允许通知由手机决定；能否在 App 未打开时收到消息，还取决于安装包是否包含推送配置。两者都就绪时才会显示为可接收远程通知。
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="前往系统通知设置"
          onPress={() => void openSystemNotificationSettings()}
          style={[styles.row, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
          testID="notification-settings-open-system"
        >
          <Text style={[styles.rowTitle, { color: theme.colors.text }]}>打开 Android 系统通知设置</Text>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable>
      </ScrollView>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 30, lineHeight: 34, marginTop: -2 },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  content: { padding: 16, gap: 14 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 16, gap: 8 },
  cardLabel: { fontSize: 12, letterSpacing: 0.4 },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  cardBody: { fontSize: 13, lineHeight: 20 },
  actionButton: { marginTop: 6, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 15, fontWeight: '700' },
  metaList: { marginTop: 4, gap: 4 },
  metaRow: { fontSize: 12, lineHeight: 18 },
  note: { fontSize: 12, lineHeight: 19, paddingHorizontal: 4 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  chevron: { fontSize: 22 },
})
