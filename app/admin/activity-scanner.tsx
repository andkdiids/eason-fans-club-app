import { useCallback, useEffect, useRef, useState } from 'react'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { adminCenterApi } from '@/src/api/admin-center'
import { activityAdminApi, type ActivityRedemptionLookup, type ActivityRedemptionSelection } from '@/src/api/activity-admin'
import { Screen } from '@/src/components/Screen'
import { ActivityRedemptionDetails, ActivityRedemptionConfirmation } from '@/src/components/ActivityRedemptionDetails'
import { activityRedemptionTokenFromScan } from '@/src/lib/qr-scan-routing'
import { canSelectRedemption, defaultRedemptionSelection, normalizeRedemptionSelection, redemptionConfirmationSnapshot, type RedemptionConfirmation } from '@/src/lib/activity-redemption-selection'
import { useAppTheme } from '@/src/theme'

export default function AdminActivityScannerScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const { activityId: requestedActivityId, scanToken } = useLocalSearchParams<{ activityId?: string; scanToken?: string }>()
  const [access, setAccess] = useState<'checking' | 'allowed' | 'denied' | 'unavailable'>('checking')
  const [permission, requestPermission] = useCameraPermissions()
  const [focused, setFocused] = useState(true)
  const [appActive, setAppActive] = useState(AppState.currentState === 'active')
  const [lookup, setLookup] = useState<ActivityRedemptionLookup | null>(null)
  const [selected, setSelected] = useState<ActivityRedemptionSelection[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState<RedemptionConfirmation | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const consumedToken = useRef<string | null>(null)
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
    if (access === 'allowed' && !scanToken && permission && !permission.granted && permission.canAskAgain) void requestPermission()
  }, [access, permission, requestPermission, scanToken])

  const onBarcodeScanned = useCallback(({ data }: { data: string }) => {
    if (access !== 'allowed' || scanLock.current || busyRef.current) return
    const token = activityRedemptionTokenFromScan(data)
    scanLock.current = true
    if (!token) { setMessage('这不是有效的活动核销二维码。'); return }
    busyRef.current = true
    setBusy(true)
    setMessage(null)
    void activityAdminApi.lookup(token).then((result) => {
      if (requestedActivityId && result.activity.id !== requestedActivityId) {
        setMessage('这不是当前活动的核销码，请扫描对应活动的二维码。')
        setLookup(null)
        return
      }
      setLookup(result)
      setSelected(defaultRedemptionSelection(result))
    }).catch((cause) => {
      if (__DEV__) console.warn('[ActivityCheckin] QR lookup failed', cause)
      setMessage(getUserFacingErrorMessage(cause, '二维码无效或暂时无法查询，请重试。'))
    }).finally(() => { busyRef.current = false; setBusy(false) })
  }, [access, requestedActivityId])

  useEffect(() => {
    if (access === 'allowed' && typeof scanToken === 'string' && consumedToken.current !== scanToken) {
      consumedToken.current = scanToken
      onBarcodeScanned({ data: scanToken })
    }
  }, [access, scanToken, onBarcodeScanned])

  const resetScan = () => {
    scanLock.current = false
    setLookup(null)
    setSelected([])
    setMessage(null)
    setConfirmation(null)
    setSubmitError(null)
  }

  const toggleSelection = (entitlement: ActivityRedemptionLookup['entitlements'][number]) => {
    if (!lookup || busyRef.current || !canSelectRedemption(entitlement, lookup, selected)) return
    setSelected((current) => normalizeRedemptionSelection(lookup, current.some((item) => item.id === entitlement.id && item.type === entitlement.type)
      ? current.filter((item) => item.id !== entitlement.id || item.type !== entitlement.type)
      : [...current, { type: entitlement.type, id: entitlement.id }]))
  }

  const confirm = () => {
    if (!lookup || !selected.length || busyRef.current) return
    const snapshot = redemptionConfirmationSnapshot(lookup, selected)
    if (snapshot.selection.length) { setSubmitError(null); setConfirmation(snapshot) }
  }

  const submitConfirmation = async () => {
    const snapshot = confirmation
    if (!snapshot) return
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setSubmitError(null)
    try {
      await activityAdminApi.confirm(snapshot.activityId, snapshot.token, snapshot.selection)
      setMessage('核销成功。')
      setLookup(null)
      setConfirmation(null)
      setSelected([])
    } catch (cause) {
      if (__DEV__) console.warn('[ActivityCheckin] Redemption confirmation failed', cause)
      setSubmitError(getUserFacingErrorMessage(cause, '核销暂未完成，请重试；如状态已变化，请再核对。'))
    } finally { busyRef.current = false; setBusy(false) }
  }

  const cameraActive = Boolean(access === 'allowed' && permission?.granted && focused && appActive && !lookup && !message && !busy && !confirmation)
  return <Screen edges={['top', 'bottom']}>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回活动" onPress={() => router.back()} style={styles.headerButton}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>扫码核销</Text>
        <View style={styles.headerButton} />
      </View>
      <View style={[styles.preview, lookup && styles.detailPreview]}>
        {access === 'checking' ? <View style={styles.contentState}><ActivityIndicator color={theme.colors.accent} /><Text style={[styles.copy, { color: theme.colors.textMuted }]}>正在验证核销权限…</Text></View> : null}
        {access === 'denied' ? <View style={styles.contentState}><Text style={[styles.copy, { color: theme.colors.text }]}>当前账号没有活动核销权限。</Text><Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonLabel}>返回</Text></Pressable></View> : null}
        {access === 'unavailable' ? <View style={styles.contentState}><Text style={[styles.copy, { color: theme.colors.text }]}>暂时无法验证核销权限，请稍后重试。</Text><Pressable accessibilityRole="button" onPress={() => void fetchAccess()} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonLabel}>重试</Text></Pressable></View> : null}
        {access === 'allowed' && permission?.granted && !lookup && !message ? <CameraView active={cameraActive} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={cameraActive ? onBarcodeScanned : undefined} style={StyleSheet.absoluteFill} /> : null}
        {access === 'allowed' && !permission?.granted && !lookup && !busy && !message ? <View style={styles.contentState}>
          <Text style={[styles.copy, { color: theme.colors.text }]}>需要相机权限才能扫描核销码。</Text>
          <Pressable accessibilityRole="button" onPress={() => permission?.canAskAgain ? void requestPermission() : void Linking.openSettings()} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonLabel}>{permission?.canAskAgain ? '允许相机权限' : '前往设置'}</Text></Pressable>
        </View> : null}
        {busy && !lookup ? <View style={[styles.resultCard, { backgroundColor: theme.colors.surface }]}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在核对报名信息…</Text></View> : null}
        {message ? <View style={[styles.resultCard, { backgroundColor: theme.colors.surface }]}><Text style={[styles.copy, { color: theme.colors.text }]}>{message}</Text><Pressable accessibilityRole="button" onPress={resetScan} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonLabel}>继续扫描</Text></Pressable></View> : null}
        {lookup ? <ActivityRedemptionDetails lookup={lookup} selected={selected} busy={busy} onToggle={toggleSelection} onReview={confirm} onReset={resetScan} /> : null}
      </View>
      <ActivityRedemptionConfirmation snapshot={confirmation} busy={busy} error={submitError} onCancel={() => { if (!busyRef.current) { setConfirmation(null); setSubmitError(null) } }} onConfirm={() => void submitConfirmation()} />
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 72, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  preview: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  detailPreview: { padding: 0, alignItems: 'stretch' },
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
