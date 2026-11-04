import { useCallback, useEffect, useRef, useState } from 'react'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { ActivityIndicator, Alert, AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { adminCenterApi } from '@/src/api/admin-center'
import { activityAdminApi, type ActivityRedemptionLookup, type ActivityRedemptionSelection } from '@/src/api/activity-admin'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export default function AdminActivityScannerScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const { activityId: requestedActivityId } = useLocalSearchParams<{ activityId?: string }>()
  const [access, setAccess] = useState<'checking' | 'allowed' | 'denied' | 'unavailable'>('checking')
  const [permission, requestPermission] = useCameraPermissions()
  const [focused, setFocused] = useState(true)
  const [appActive, setAppActive] = useState(AppState.currentState === 'active')
  const [lookup, setLookup] = useState<ActivityRedemptionLookup | null>(null)
  const [selected, setSelected] = useState<ActivityRedemptionSelection[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const scanLock = useRef(false)
  const busyRef = useRef(false)

  const fetchAccess = useCallback(async () => {
    try {
      const modules = await adminCenterApi.capabilities()
      const allowed = modules.some((module) => module.id === 'activities' && module.available && module.scopes.includes('activity_manage'))
      setAccess(allowed ? 'allowed' : 'denied')
    } catch (cause) {
      if (__DEV__) console.warn('[ActivityCheckin] Unable to verify scanner permission', cause)
      setAccess('unavailable')
    }
  }, [])

  useFocusEffect(useCallback(() => {
    setFocused(true)
    setAccess('checking')
    void fetchAccess()
    return () => { setFocused(false); scanLock.current = false }
  }, [fetchAccess]))
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setAppActive(state === 'active'))
    return () => listener.remove()
  }, [])
  useEffect(() => {
    if (access === 'allowed' && permission && !permission.granted && permission.canAskAgain) void requestPermission()
  }, [access, permission, requestPermission])

  const onBarcodeScanned = useCallback(({ data }: { data: string }) => {
    if (scanLock.current || busyRef.current) return
    scanLock.current = true
    busyRef.current = true
    setBusy(true)
    setMessage(null)
    void activityAdminApi.lookup(data).then((result) => {
      if (requestedActivityId && result.activity.id !== requestedActivityId) {
        setMessage('这不是当前活动的核销码，请扫描对应活动的二维码。')
        setLookup(null)
        return
      }
      setLookup(result)
      setSelected(result.entitlements.filter((item) => item.selectable && item.redeemable && item.defaultSelected).map(({ type, id }) => ({ type, id })))
    }).catch((cause) => {
      if (__DEV__) console.warn('[ActivityCheckin] QR lookup failed', cause)
      setMessage(getUserFacingErrorMessage(cause, '二维码无效或暂时无法查询，请重试。'))
    }).finally(() => { busyRef.current = false; setBusy(false) })
  }, [requestedActivityId])

  const resetScan = () => {
    scanLock.current = false
    setLookup(null)
    setSelected([])
    setMessage(null)
  }

  const toggleSelection = (entitlement: ActivityRedemptionLookup['entitlements'][number]) => {
    if (!entitlement.selectable || !entitlement.redeemable) return
    setSelected((current) => current.some((item) => item.id === entitlement.id && item.type === entitlement.type)
      ? current.filter((item) => item.id !== entitlement.id || item.type !== entitlement.type)
      : [...current, { type: entitlement.type, id: entitlement.id }])
  }

  const confirm = () => {
    if (!lookup || !selected.length || busyRef.current) return
    const selectedEntitlements = lookup.entitlements.filter((item) => selected.some((choice) => choice.id === item.id && choice.type === item.type))
    Alert.alert('确认核销', `将为 ${lookup.user.nickname}（UID ${lookup.user.uid}）处理：${selectedEntitlements.map((item) => item.title).join('、')}。`, [
      { text: '再核对', style: 'cancel' },
      { text: '确认核销', style: 'destructive', onPress: () => void submitConfirmation(lookup, selected) },
    ])
  }

  const submitConfirmation = async (current: ActivityRedemptionLookup, choices: readonly ActivityRedemptionSelection[]) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      await activityAdminApi.confirm(current.activity.id, current.token, choices)
      setMessage('核销成功。')
      setLookup(null)
    } catch (cause) {
      if (__DEV__) console.warn('[ActivityCheckin] Redemption confirmation failed', cause)
      setMessage(getUserFacingErrorMessage(cause, '核销暂未完成，请重新查询后再试。'))
    } finally { busyRef.current = false; setBusy(false) }
  }

  const cameraActive = Boolean(access === 'allowed' && permission?.granted && focused && appActive && !lookup && !message && !busy)
  return <Screen edges={['top', 'bottom']}>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回活动" onPress={() => router.back()} style={styles.headerButton}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>扫码核销</Text>
        <View style={styles.headerButton} />
      </View>
      <View style={styles.preview}>
        {access === 'checking' ? <View style={styles.contentState}><ActivityIndicator color={theme.colors.accent} /><Text style={[styles.copy, { color: theme.colors.textMuted }]}>正在验证核销权限…</Text></View> : null}
        {access === 'denied' ? <View style={styles.contentState}><Text style={[styles.copy, { color: theme.colors.text }]}>当前账号没有活动核销权限。</Text><Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonLabel}>返回</Text></Pressable></View> : null}
        {access === 'unavailable' ? <View style={styles.contentState}><Text style={[styles.copy, { color: theme.colors.text }]}>暂时无法验证核销权限，请稍后重试。</Text><Pressable accessibilityRole="button" onPress={() => void fetchAccess()} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonLabel}>重试</Text></Pressable></View> : null}
        {access === 'allowed' && permission?.granted && !lookup && !message ? <CameraView active={cameraActive} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={cameraActive ? onBarcodeScanned : undefined} style={StyleSheet.absoluteFill} /> : null}
        {access === 'allowed' && !permission?.granted ? <View style={styles.contentState}>
          <Text style={[styles.copy, { color: theme.colors.text }]}>需要相机权限才能扫描核销码。</Text>
          <Pressable accessibilityRole="button" onPress={() => permission?.canAskAgain ? void requestPermission() : undefined} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonLabel}>{permission?.canAskAgain ? '允许相机权限' : '相机权限不可用'}</Text></Pressable>
        </View> : null}
        {busy ? <View style={[styles.resultCard, { backgroundColor: theme.colors.surface }]}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在核对报名信息…</Text></View> : null}
        {message ? <View style={[styles.resultCard, { backgroundColor: theme.colors.surface }]}><Text style={[styles.copy, { color: theme.colors.text }]}>{message}</Text><Pressable accessibilityRole="button" onPress={resetScan} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonLabel}>继续扫描</Text></Pressable></View> : null}
        {lookup ? <View style={[styles.resultCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.activityTitle, { color: theme.colors.text }]}>{lookup.activity.title}</Text>
          <Text style={[styles.copy, { color: theme.colors.textMuted }]}>{lookup.user.nickname} · UID {lookup.user.uid}</Text>
          <Text style={[styles.copy, { color: lookup.registration.checkedInAt || lookup.registration.verifiedAt ? theme.colors.success : theme.colors.accent }]}>{lookup.registration.checkedInAt || lookup.registration.verifiedAt ? '已经核销' : lookup.registration.status === 'ACTIVE' ? '已报名 · 待核销' : '报名已取消'}</Text>
          <View style={styles.entitlementList}>{lookup.entitlements.map((item) => {
            const chosen = selected.some((choice) => choice.id === item.id && choice.type === item.type)
            return <Pressable key={`${item.type}:${item.id}`} accessibilityRole="checkbox" accessibilityState={{ checked: chosen, disabled: !item.selectable || !item.redeemable }} disabled={!item.selectable || !item.redeemable} onPress={() => toggleSelection(item)} style={[styles.entitlement, { borderColor: chosen ? theme.colors.accent : theme.colors.border, opacity: item.selectable && item.redeemable ? 1 : 0.65 }]}>
              <Text style={{ color: theme.colors.text, flex: 1 }}>{item.title}{item.quantity > 1 ? ` ×${item.quantity}` : ''}</Text><Text style={{ color: item.status === 'REDEEMED' ? theme.colors.success : theme.colors.textMuted }}>{item.status === 'REDEEMED' ? '已核销' : item.selectable && item.redeemable ? (chosen ? '✓' : '待核销') : '暂不可核销'}</Text>
            </Pressable>
          })}</View>
          {selected.length ? <Pressable accessibilityRole="button" disabled={busy} onPress={confirm} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonLabel}>确认核销</Text></Pressable> : null}
          <Pressable accessibilityRole="button" disabled={busy} onPress={resetScan} style={styles.secondary}><Text style={{ color: theme.colors.accent }}>取消并继续扫描</Text></Pressable>
        </View> : null}
      </View>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 72, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  preview: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  contentState: { alignItems: 'center', gap: 14 },
  copy: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  resultCard: { width: '100%', maxWidth: 420, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 18, alignItems: 'stretch', gap: 12 },
  activityTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  entitlementList: { gap: 8 },
  entitlement: { minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  button: { minHeight: 48, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})
