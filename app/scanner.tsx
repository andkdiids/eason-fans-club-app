import { useCallback, useEffect, useRef, useState } from 'react'
import { useFocusEffect, useRouter } from 'expo-router'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as WebBrowser from 'expo-web-browser'
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { profileApi } from '@/src/api/profile'
import { Screen } from '@/src/components/Screen'
import { profileRouteForUid } from '@/src/lib/user-identity'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { parseQrScanPayload, qrUserRecordMatches, activityRedemptionRoute, type QrScanTarget } from '@/src/lib/qr-scan-routing'
import { useAppTheme } from '@/src/theme'

type ScanState =
  | { kind: 'checking' }
  | { kind: 'not-found' }
  | { kind: 'lookup-error' }
  | { kind: 'unsupported' }
  | { kind: 'blocked' }
  | { kind: 'text'; value: string }
  | { kind: 'external'; target: Extract<QrScanTarget, { kind: 'external' }> }
  | { kind: 'camera-error' }

export default function ScannerScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const [permission, requestPermission] = useCameraPermissions()
  const [focused, setFocused] = useState(true)
  const [appActive, setAppActive] = useState(AppState.currentState === 'active')
  const [scanState, setScanState] = useState<ScanState | null>(null)
  const [openingExternal, setOpeningExternal] = useState(false)
  const scanLock = useRef(false)

  useFocusEffect(useCallback(() => {
    setFocused(true)
    return () => {
      setFocused(false)
      scanLock.current = false
      setScanState(null)
    }
  }, []))

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setAppActive(state === 'active'))
    return () => subscription.remove()
  }, [])

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission()
  }, [permission, requestPermission])

  const handleTarget = useCallback(async (target: QrScanTarget) => {
    if (target.kind === 'activity-redemption') {
      router.push(activityRedemptionRoute(target.token))
      return
    }
    if (target.kind === 'user') {
      setScanState({ kind: 'checking' })
      try {
        const response = await profileApi.lookup(target.uid)
        const user = response.results.find((record) => qrUserRecordMatches(record, target.uid))
        if (!user) {
          setScanState({ kind: 'not-found' })
          return
        }
        const route = profileRouteForUid(target.uid)
        if (!route) {
          setScanState({ kind: 'not-found' })
          return
        }
        router.push(route)
      } catch {
        setScanState({ kind: 'lookup-error' })
      }
      return
    }
    if (target.kind === 'post') {
      router.push(postDetailRoute(target.postId))
      return
    }
    if (target.kind === 'external') {
      setScanState({ kind: 'external', target })
      return
    }
    if (target.kind === 'text') {
      setScanState({ kind: 'text', value: target.value })
      return
    }
    setScanState(target.kind === 'blocked' ? { kind: 'blocked' } : { kind: 'unsupported' })
  }, [router])

  const onBarcodeScanned = useCallback(({ data }: { data: string }) => {
    if (scanLock.current) return
    scanLock.current = true
    void handleTarget(parseQrScanPayload(data))
  }, [handleTarget])

  const resumeScanning = useCallback(() => {
    scanLock.current = false
    setScanState(null)
    setOpeningExternal(false)
  }, [])

  const openExternal = useCallback(async () => {
    if (scanState?.kind !== 'external' || openingExternal) return
    setOpeningExternal(true)
    try {
      await WebBrowser.openBrowserAsync(scanState.target.url)
      resumeScanning()
    } catch {
      setScanState({ kind: 'lookup-error' })
      setOpeningExternal(false)
    }
  }, [openingExternal, resumeScanning, scanState])

  const cameraActive = Boolean(permission?.granted && focused && appActive && !scanState)

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.header, { paddingTop: 2 }]}>
          <Pressable accessibilityLabel="关闭扫一扫" accessibilityRole="button" onPress={() => router.back()} style={styles.headerButton} testID="scanner-close">
            <Text style={[styles.closeGlyph, { color: theme.colors.text }]}>×</Text>
          </Pressable>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>扫一扫</Text>
          <View style={styles.headerButton} />
        </View>
        <View style={styles.preview}>
          {permission?.granted && !scanState?.kind.startsWith('camera-') ? (
            <CameraView
              active={cameraActive}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={cameraActive ? onBarcodeScanned : undefined}
              onMountError={() => setScanState({ kind: 'camera-error' })}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          {!permission?.granted ? (
            <View style={styles.stateWrap}>
              <Text style={styles.stateTitle}>需要相机权限才能扫码</Text>
              <Text style={styles.stateCopy}>允许相机权限后即可扫描用户二维码或其他二维码。</Text>
              <Pressable accessibilityRole="button" onPress={() => permission?.canAskAgain ? void requestPermission() : void Linking.openSettings()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent }]}>
                <Text style={styles.primaryButtonText}>{permission?.canAskAgain ? '允许相机权限' : '前往系统设置'}</Text>
              </Pressable>
            </View>
          ) : null}
          {permission?.granted && cameraActive ? (
            <View pointerEvents="none" style={styles.guideWrap}>
              <Svg width={268} height={268} viewBox="0 0 268 268">
                <Path d="M24 78V28a4 4 0 0 1 4-4h50M190 24h50a4 4 0 0 1 4 4v50M244 190v50a4 4 0 0 1-4 4h-50M78 244H28a4 4 0 0 1-4-4v-50" fill="none" stroke="#FFFFFF" strokeOpacity={0.92} strokeWidth={3} strokeLinecap="round" />
              </Svg>
            </View>
          ) : null}
          {scanState ? <ScanResultCard state={scanState} openingExternal={openingExternal} onResume={resumeScanning} onOpenExternal={() => void openExternal()} /> : null}
        </View>
        <View style={styles.footer}>
          <Text style={[styles.footerCopy, { color: theme.colors.textMuted }]}>扫描用户二维码或其他二维码</Text>
          {permission?.granted && !scanState && !appActive ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}
        </View>
      </View>
    </Screen>
  )
}

function ScanResultCard({ state, openingExternal, onResume, onOpenExternal }: { state: ScanState; openingExternal: boolean; onResume: () => void; onOpenExternal: () => void }) {
  const theme = useAppTheme()
  const title = state.kind === 'checking' ? '正在查找用户…'
    : state.kind === 'not-found' ? '未找到该用户'
      : state.kind === 'lookup-error' ? '暂时无法完成操作'
        : state.kind === 'unsupported' ? '暂不支持打开此类 E院内容'
          : state.kind === 'blocked' ? '不支持此链接类型'
            : state.kind === 'camera-error' ? '相机暂时无法启动'
              : state.kind === 'external' ? '即将打开'
                : '扫描结果'
  const description = state.kind === 'lookup-error' ? '请检查网络后重试。'
    : state.kind === 'unsupported' ? '该内容目前没有对应的移动端页面。'
      : state.kind === 'blocked' ? '为保护安全，此二维码不会被执行。'
        : state.kind === 'camera-error' ? '请确认相机可用后重新尝试。'
          : state.kind === 'external' ? `${state.target.secure ? '' : '连接可能不安全 · '}${state.target.hostname}`
            : state.kind === 'text' ? state.value
              : state.kind === 'not-found' ? '请确认二维码中的公开 UID 正确。'
                : ''
  return (
    <View style={styles.resultBackdrop}>
      <View style={[styles.resultCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.resultTitle, { color: theme.colors.text }]}>{title}</Text>
        {state.kind === 'text' ? <Text selectable style={[styles.resultCopy, { color: theme.colors.textMuted }]}>{description}</Text> : description ? <Text style={[styles.resultCopy, { color: theme.colors.textMuted }]}>{description}</Text> : null}
        {state.kind === 'external' ? (
          <Pressable accessibilityRole="button" disabled={openingExternal} onPress={onOpenExternal} style={[styles.resultPrimary, { backgroundColor: theme.colors.accent }]}>
            {openingExternal ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.resultPrimaryText}>打开</Text>}
          </Pressable>
        ) : null}
        {state.kind !== 'checking' ? <Pressable accessibilityRole="button" onPress={onResume} style={styles.resultSecondary}><Text style={[styles.resultSecondaryText, { color: theme.colors.text }]}>继续扫码</Text></Pressable> : <ActivityIndicator color={theme.colors.accent} size="small" style={{ marginTop: 18 }} />}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 50, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeGlyph: { fontSize: 30, lineHeight: 34, fontWeight: '300' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  preview: { flex: 1, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  guideWrap: { position: 'absolute', width: 268, height: 268, alignItems: 'center', justifyContent: 'center' },
  footer: { minHeight: 66, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, gap: 10 },
  footerCopy: { fontSize: 13, textAlign: 'center' },
  stateWrap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30, gap: 12 },
  stateTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  stateCopy: { color: 'rgba(255,255,255,0.72)', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  primaryButton: { minHeight: 44, borderRadius: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 5 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  resultBackdrop: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', padding: 18, backgroundColor: 'rgba(0,0,0,0.38)' },
  resultCard: { borderRadius: 14, padding: 18, borderWidth: StyleSheet.hairlineWidth },
  resultTitle: { fontSize: 16, fontWeight: '700' },
  resultCopy: { fontSize: 13, lineHeight: 19, marginTop: 8 },
  resultPrimary: { minHeight: 44, marginTop: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  resultPrimaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  resultSecondary: { minHeight: 44, marginTop: 5, alignItems: 'center', justifyContent: 'center' },
  resultSecondaryText: { fontSize: 14, fontWeight: '600' },
})
