import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { ActivityIndicator, Alert, BackHandler, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import { useRouter } from 'expo-router'
import { ApiError, apiClient } from '@/src/api/client'
import { ecenterApi } from '@/src/api/ecenter'
import { useAuth } from '@/src/auth/AuthProvider'
import { isAuthRestoring } from '@/src/auth/lifecycle'
import { formatQaRequestFailure, getQaRequestFailureDetails, isQaDiagnosticBuildEnabled } from '@/src/lib/qa-diagnostics'
import { getEcenterRoute, type MobileEcenterFeature } from '@/src/lib/phase6a'
import { hasNativeAdminAccess } from '@/src/lib/admin-access'
import { useAppTheme } from '@/src/theme'
import { useReduceMotion } from '@/src/lib/use-reduce-motion'

export type EcenterSnap = 'closed' | 'half' | 'full'
type EcenterContextValue = {
  open: () => void
  close: () => void
  dismiss: () => void
  setHomeFocused: (focused: boolean) => void
  homeFocused: boolean
  isOpen: boolean
  snap: EcenterSnap
  translationY: SharedValue<number>
  isDragging: SharedValue<boolean>
  availableHeight: number
  halfOffset: number
  prepareGestureOpen: () => void
  setSnapFromGesture: (snap: EcenterSnap) => void
  hideFromGesture: () => void
}
const EcenterContext = createContext<EcenterContextValue | null>(null)
const ECENTER_MAX_VISIBLE_FRACTION = 0.75

export function EcenterProvider({ children }: PropsWithChildren) {
  const theme = useAppTheme()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const reduceMotion = useReduceMotion()
  const [isOpen, setIsOpen] = useState(false)
  const [homeFocused, setHomeFocused] = useState(false)
  const [snap, setSnap] = useState<EcenterSnap>('closed')
  const usableHeight = Math.max(1, height - insets.top - insets.bottom - theme.spacing.tabContentHeight)
  const availableHeight = usableHeight * ECENTER_MAX_VISIBLE_FRACTION
  const halfOffset = availableHeight * 0.4
  const translationY = useSharedValue(availableHeight)
  const isDragging = useSharedValue(false)

  const hideFromGesture = useCallback(() => setIsOpen(false), [])
  const prepareGestureOpen = useCallback(() => setIsOpen(true), [])
  const setSnapFromGesture = useCallback((nextSnap: EcenterSnap) => setSnap(nextSnap), [])
  const open = useCallback(() => {
    cancelAnimation(translationY)
    setIsOpen(true)
    setSnap('full')
    // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value owns the interactive sheet position.
    translationY.value = reduceMotion ? withTiming(0, { duration: 110 }) : withSpring(0, { damping: 30, stiffness: 260, overshootClamping: true })
  }, [reduceMotion, translationY])
  const close = useCallback(() => {
    setSnap('closed')
    const onClosed = (finished: boolean | undefined) => {
      'worklet'
      if (finished) scheduleOnRN(hideFromGesture)
    }
    // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value owns the interactive sheet position.
    translationY.value = reduceMotion
      ? withTiming(availableHeight, { duration: 110 }, onClosed)
      : withSpring(availableHeight, { damping: 32, stiffness: 270, overshootClamping: true }, onClosed)
  }, [availableHeight, hideFromGesture, reduceMotion, translationY])
  const dismiss = useCallback(() => {
    cancelAnimation(translationY)
    setIsOpen(false)
    setSnap('closed')
    // eslint-disable-next-line react-hooks/immutability -- Clear the UI-thread sheet position before leaving Home.
    translationY.value = availableHeight
  }, [availableHeight, translationY])

  const lastHeight = useRef(availableHeight)
  useEffect(() => {
    if (lastHeight.current === availableHeight) return
    lastHeight.current = availableHeight
    // A dimensions/safe-area update must never take ownership from an active UI-thread pan.
    if (isDragging.value) return
    const target = !isOpen || snap === 'closed' ? availableHeight : snap === 'full' ? 0 : halfOffset
    // eslint-disable-next-line react-hooks/immutability -- Responsive snap point is applied on the UI thread.
    translationY.value = reduceMotion ? withTiming(target, { duration: 110 }) : withSpring(target, { damping: 30, stiffness: 260, overshootClamping: true })
  }, [availableHeight, halfOffset, isDragging, isOpen, reduceMotion, snap, translationY])

  const value = useMemo<EcenterContextValue>(() => ({
    open, close, dismiss, setHomeFocused, homeFocused, isOpen, snap, translationY, isDragging, availableHeight, halfOffset,
    prepareGestureOpen, setSnapFromGesture, hideFromGesture,
  }), [availableHeight, close, dismiss, halfOffset, hideFromGesture, homeFocused, isDragging, isOpen, open, prepareGestureOpen, setSnapFromGesture, snap, translationY])
  return <EcenterContext.Provider value={value}><View style={styles.provider}>{children}<EcenterSheet /></View></EcenterContext.Provider>
}

export function useEcenterCenter() {
  const value = useContext(EcenterContext)
  if (!value) throw new Error('useEcenterCenter must be used within EcenterProvider')
  return value
}

const iconNames: Record<string, { ios: string; android: string }> = {
  archive: { ios: 'archivebox', android: 'inventory_2' },
  bell: { ios: 'bell', android: 'notifications' },
  calendar: { ios: 'calendar', android: 'calendar_month' },
  camera: { ios: 'camera', android: 'photo_camera' },
  chart: { ios: 'chart.bar', android: 'insert_chart' },
  check: { ios: 'checkmark.square', android: 'task_alt' },
  feedback: { ios: 'bubble.left.and.exclamationmark.bubble.right', android: 'feedback' },
  forum: { ios: 'square.and.pencil', android: 'edit_note' },
  friends: { ios: 'person.2', android: 'group' },
  gift: { ios: 'gift', android: 'card_giftcard' },
  home: { ios: 'house', android: 'home' },
  music: { ios: 'music.note', android: 'music_note' },
  palette: { ios: 'paintpalette', android: 'palette' },
  pill: { ios: 'pills', android: 'medication' },
  settings: { ios: 'gearshape', android: 'settings' },
  star: { ios: 'star', android: 'star' },
  sticker: { ios: 'face.smiling', android: 'sentiment_satisfied' },
  stethoscope: { ios: 'stethoscope', android: 'medical_services' },
  user: { ios: 'person', android: 'person' },
}

const FeatureIcon = memo(function FeatureIcon({ icon, color }: { icon?: string; color: string }) {
  const names = iconNames[icon || ''] || iconNames.archive
  return <SymbolView name={{ ios: names.ios as SFSymbol, android: names.android as AndroidSymbol, web: names.android as AndroidSymbol }} tintColor={color} size={26} style={styles.iconGlyph} fallback={<View style={[styles.iconFallback, { borderColor: color }]} />} />
})

function EcenterEntry({ feature, editing, onNavigate, onMove, onToggleHidden }: { feature: MobileEcenterFeature; editing: boolean; onNavigate: (feature: MobileEcenterFeature) => void; onMove: (key: string, direction: -1 | 1) => void; onToggleHidden: (key: string) => void }) {
  const theme = useAppTheme()
  const adminEntry = feature.featureKey === 'ADMIN' && feature.requiresAdmin === true
  const enabled = feature.isEnabled !== false && !feature.hidden && (Boolean(getEcenterRoute(feature)) || adminEntry)
  const iconColor = enabled ? theme.colors.accent : theme.colors.textMuted
  return <View testID={`ecenter-entry-${feature.featureKey}`} style={styles.entry}>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !enabled }} accessibilityHint={enabled ? undefined : '暂未开放'} onPress={() => onNavigate(feature)} style={({ pressed }) => [styles.entryPress, pressed && { backgroundColor: theme.colors.surfaceMuted }]}>
      <View style={styles.entryIcon} testID={`ecenter-entry-icon-${feature.featureKey}`}><FeatureIcon icon={feature.icon} color={iconColor} /></View>
      <Text testID={`ecenter-entry-label-${feature.featureKey}`} style={[styles.entryLabel, { color: enabled ? theme.colors.text : theme.colors.textMuted }]} numberOfLines={2} ellipsizeMode="tail">{feature.label}</Text>
    </Pressable>
    {editing && feature.editable !== false ? <View style={styles.editActions}><Pressable accessibilityLabel={`上移${feature.label}`} onPress={() => onMove(feature.featureKey, -1)}><Text style={{ color: theme.colors.accent }}>↑</Text></Pressable><Pressable accessibilityLabel={`下移${feature.label}`} onPress={() => onMove(feature.featureKey, 1)}><Text style={{ color: theme.colors.accent }}>↓</Text></Pressable>{feature.hideable ? <Pressable accessibilityLabel={`${feature.hidden ? '显示' : '隐藏'}${feature.label}`} onPress={() => onToggleHidden(feature.featureKey)}><Text style={{ color: theme.colors.accent }}>{feature.hidden ? '显示' : '隐藏'}</Text></Pressable> : null}</View> : null}
  </View>
}

function EcenterSheet() {
  const theme = useAppTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { isOpen, homeFocused, close, dismiss, snap, translationY, isDragging, availableHeight, halfOffset, setSnapFromGesture, hideFromGesture } = useEcenterCenter()
  const visible = homeFocused && isOpen
  const { height } = useWindowDimensions()
  const sheetTop = insets.top + Math.max(1, height - insets.top - insets.bottom - theme.spacing.tabContentHeight) - availableHeight
  const reduceMotion = useReduceMotion()
  const { status, authReady, user, errorMessage: authError, retryRestore } = useAuth()
  const [features, setFeatures] = useState<MobileEcenterFeature[]>([])
  const [featuresUserId, setFeaturesUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<unknown | null>(null)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const scrollOffset = useSharedValue(0)
  const dragOrigin = useSharedValue(0)
  const handoffTranslation = useSharedValue(0)
  const sheetMoved = useSharedValue(false)

  const load = useCallback(async () => {
    if (isAuthRestoring(status) || !authReady) {
      setLoading(true)
      setErrorMessage(null)
      setLoadError(null)
      return
    }
    if (status === 'unauthenticated') {
      setLoading(false)
      setErrorMessage('请先登录')
      setLoadError(null)
      return
    }
    if (!user) {
      setLoading(false)
      setErrorMessage(status === 'network-error'
        ? authError || '登录状态暂时无法确认，请检查网络后重试'
        : '登录状态暂时无法确认，请重试')
      setLoadError(null)
      return
    }
    setLoading(true); setErrorMessage(null); setLoadError(null)
    try {
      setFeatures(await ecenterApi.list())
      setFeaturesUserId(user.id)
    } catch (error: unknown) {
      setLoadError(error)
      setErrorMessage(error instanceof ApiError && error.status !== 401
        ? error.message
        : 'E院中心加载失败，请重试')
    } finally {
      setLoading(false)
    }
  }, [authError, authReady, status, user])

  const qaLoadFailure = loadError ? getQaRequestFailureDetails(loadError, Boolean(apiClient.getAccessToken())) : null

  useEffect(() => { if (visible) void load() }, [visible, load])

  useEffect(() => {
    if (!visible) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close()
      return true
    })
    return () => subscription.remove()
  }, [close, visible])

  const panGesture = useMemo(() => Gesture.Pan()
    .enabled(visible)
    .activeOffsetY([-10, 10])
    .failOffsetX([-24, 24])
    .onStart(() => {
      cancelAnimation(translationY)
      // eslint-disable-next-line react-hooks/immutability -- Pan ownership is tracked on the UI thread.
      isDragging.value = true
      // eslint-disable-next-line react-hooks/immutability -- UI-thread pan bookkeeping uses Reanimated shared values.
      dragOrigin.value = translationY.value
      // eslint-disable-next-line react-hooks/immutability -- UI-thread pan bookkeeping uses Reanimated shared values.
      handoffTranslation.value = 0
      // eslint-disable-next-line react-hooks/immutability -- UI-thread pan bookkeeping uses Reanimated shared values.
      sheetMoved.value = false
    })
    .onUpdate((event) => {
      // At FULL, let an already-scrolled content view consume downward motion until it reaches
      // the top. Keep recording the consumed translation so the sheet can take over continuously.
      if (scrollOffset.value > 1 && event.translationY > 0) {
        // eslint-disable-next-line react-hooks/immutability -- UI-thread pan bookkeeping uses Reanimated shared values.
        handoffTranslation.value = event.translationY
        return
      }
      const delta = event.translationY - handoffTranslation.value
      // eslint-disable-next-line react-hooks/immutability -- UI-thread pan keeps the sheet 1:1 with the finger.
      translationY.value = Math.max(0, Math.min(availableHeight, dragOrigin.value + delta))
      // eslint-disable-next-line react-hooks/immutability -- UI-thread pan bookkeeping uses Reanimated shared values.
      if (Math.abs(delta) > 1) sheetMoved.value = true
    })
    .onEnd((event) => {
      if (!sheetMoved.value) {
        // eslint-disable-next-line react-hooks/immutability -- End UI-thread pan ownership without a React update.
        isDragging.value = false
        return
      }
      const projected = Math.max(0, Math.min(availableHeight, translationY.value + event.velocityY * 0.18))
      const points = [0, halfOffset, availableHeight]
      let targetIndex = 0
      for (let index = 1; index < points.length; index += 1) {
        if (Math.abs(points[index] - projected) < Math.abs(points[targetIndex] - projected)) targetIndex = index
      }
      const targetSnap: EcenterSnap = targetIndex === 0 ? 'full' : targetIndex === 1 ? 'half' : 'closed'
      const onSnapComplete = (finished: boolean | undefined) => {
        'worklet'
        // The semantic snap state changes only after the position animation completes, avoiding
        // a React/layout pass while the sheet is settling and keeping the content scroll disabled.
        isDragging.value = false
        if (!finished) return
        scheduleOnRN(setSnapFromGesture, targetSnap)
        if (targetSnap === 'closed') scheduleOnRN(hideFromGesture)
      }
      if (reduceMotion) {
        // eslint-disable-next-line react-hooks/immutability -- UI-thread snap animation follows the pan release.
        translationY.value = withTiming(points[targetIndex], { duration: 110 }, onSnapComplete)
      } else {
        translationY.value = withSpring(points[targetIndex], { damping: 30, stiffness: 260, overshootClamping: true }, onSnapComplete)
      }
    })
    .onFinalize((_event, success) => {
      if (success) return
      // eslint-disable-next-line react-hooks/immutability -- Reset shared ownership after a cancelled pan.
      isDragging.value = false
    }), [availableHeight, dragOrigin, halfOffset, handoffTranslation, hideFromGesture, isDragging, reduceMotion, scrollOffset, setSnapFromGesture, sheetMoved, translationY, visible])
  const scrollGesture = useMemo(() => Gesture.Native().simultaneousWithExternalGesture(panGesture), [panGesture])
  // eslint-disable-next-line react-hooks/immutability -- Native scroll position is mirrored into a UI-thread shared value.
  const scrollHandler = useAnimatedScrollHandler({ onScroll: (event) => { scrollOffset.value = event.contentOffset.y } })
  const sheetAnimatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translationY.value }] }))
  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(0.42, ((availableHeight - translationY.value) / Math.max(halfOffset, 1)) * 0.42)),
  }))

  const visibleFeatures = features.filter((feature) => feature.showInCenter !== false && (!feature.hidden || editing))
  // The sheet stays mounted. Keep same-user icon views mounted while entry metadata refreshes;
  // expo-symbols otherwise shows an empty local-font placeholder on each remount.
  const showFeatures = status === 'authenticated' && authReady && featuresUserId === user?.id && !errorMessage
  const chunks: MobileEcenterFeature[][] = []
  for (let index = 0; index < visibleFeatures.length; index += 3) chunks.push(visibleFeatures.slice(index, index + 3))

  function navigate(feature: MobileEcenterFeature) {
    const route = getEcenterRoute(feature)
    if (route && feature.isEnabled !== false && !feature.hidden) {
      dismiss()
      router.push(route as never)
      return
    }
    if (hasNativeAdminAccess(features) && feature.featureKey === 'ADMIN' && !feature.hidden) {
      dismiss()
      router.push('/admin')
      return
    }
    Alert.alert('暂未开放')
  }

  function move(featureKey: string, direction: -1 | 1) {
    setFeatures((current) => {
      const next = [...current]
      const index = next.findIndex((feature) => feature.featureKey === featureKey)
      const target = index + direction
      if (index < 0 || target < 0 || target >= next.length) return current
      const [item] = next.splice(index, 1); next.splice(target, 0, item)
      return next.map((feature, position) => ({ ...feature, sortOrder: position }))
    })
    setSaveMessage(null)
  }

  function toggleHidden(featureKey: string) {
    setFeatures((current) => current.map((feature) => feature.featureKey === featureKey && feature.hideable ? { ...feature, hidden: !feature.hidden } : feature))
    setSaveMessage(null)
  }

  async function save() {
    setSaving(true); setSaveMessage(null)
    try {
      const next = await ecenterApi.update(features.filter((feature) => feature.editable !== false).map((feature, index) => ({ itemKey: feature.featureKey, sortOrder: index, hidden: feature.hideable ? feature.hidden === true : false })))
      setFeatures(next); setEditing(false); setSaveMessage('已保存')
    } catch (error: unknown) { setSaveMessage(error instanceof ApiError ? error.message : 'E院中心设置暂时无法保存') } finally { setSaving(false) }
  }

  async function reset() {
    setSaving(true); setSaveMessage(null)
    try { setFeatures(await ecenterApi.reset()); setSaveMessage('已恢复默认顺序') } catch (error: unknown) { setSaveMessage(error instanceof ApiError ? error.message : '恢复默认设置失败') } finally { setSaving(false) }
  }

  return <View pointerEvents={visible ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, !visible && styles.inactive]}>
    <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={[styles.backdropArea, { bottom: insets.bottom + theme.spacing.tabContentHeight }, backdropAnimatedStyle]}>
      <Pressable accessibilityLabel="关闭 E院中心" onPress={close} style={styles.backdrop} />
    </Animated.View>
    <GestureDetector gesture={panGesture}>
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        accessibilityViewIsModal={visible}
        accessibilityState={{ expanded: snap !== 'closed' }}
        style={[styles.sheet, { top: sheetTop, bottom: insets.bottom + theme.spacing.tabContentHeight, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }, sheetAnimatedStyle]}
        testID="e-center-sheet"
      >
        <View style={styles.handleRow} accessibilityLabel="拖动展开或关闭 E院中心"><View style={[styles.handle, { backgroundColor: theme.colors.border }]} /></View>
        <View style={styles.header}><View><Text style={[styles.kicker, { color: theme.colors.accent }]}>EASON FANS CLUB</Text><Text style={[styles.title, { color: theme.colors.text }]}>E院中心</Text></View><View style={styles.headerActions}><Pressable accessibilityRole="button" accessibilityLabel={editing ? '完成编辑 E院中心' : '编辑 E院中心'} onPress={() => { if (editing) void save(); else setEditing(true) }} disabled={saving} testID="e-center-edit"><Text style={[styles.edit, { color: theme.colors.accent }]}>{editing ? (saving ? '保存中…' : '完成') : '编辑'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="关闭 E院中心" onPress={close} testID="e-center-close"><Text style={[styles.close, { color: theme.colors.textMuted }]}>×</Text></Pressable></View></View>
        {saveMessage ? <Text style={[styles.saveMessage, { color: theme.colors.textMuted }]}>{saveMessage}</Text> : null}
        <GestureDetector gesture={scrollGesture}>
          <Animated.ScrollView style={styles.gridViewport} contentContainerStyle={styles.gridScroll} showsVerticalScrollIndicator={false} scrollEventThrottle={16} onScroll={scrollHandler} scrollEnabled={snap === 'full'} bounces={false}>
            {loading && !showFeatures ? <ActivityIndicator color={theme.colors.accent} style={styles.loading} /> : null}
            {errorMessage ? <View style={{ alignItems: 'center', paddingVertical: 10 }}>
              <Text style={[styles.error, { color: theme.colors.danger }]}>{errorMessage}</Text>
              {isQaDiagnosticBuildEnabled() && qaLoadFailure ? <Text testID="e-center-qa-diagnostic" style={[styles.qaDiagnostic, { color: theme.colors.textMuted }]}>{formatQaRequestFailure(qaLoadFailure)}</Text> : null}
              {status !== 'unauthenticated' ? <Pressable accessibilityRole="button" onPress={() => {
                if (status === 'network-error' && !user) void retryRestore()
                else void load()
              }} testID="e-center-retry"><Text style={{ color: theme.colors.accent, fontSize: 13, fontWeight: '700', padding: 8 }}>重试</Text></Pressable> : null}
            </View> : null}
            {showFeatures ? chunks.map((chunk, rowIndex) => <View key={`row-${rowIndex}`} style={styles.gridRow}>{chunk.map((feature) => <EcenterEntry key={feature.featureKey} feature={feature} editing={editing} onNavigate={navigate} onMove={move} onToggleHidden={toggleHidden} />)}{chunk.length < 3 ? Array.from({ length: 3 - chunk.length }).map((_, index) => <View key={`empty-${index}`} style={styles.gridSpacer} />) : null}</View>) : null}
            {!loading && showFeatures && features.length === 0 ? <Text style={[styles.empty, { color: theme.colors.textMuted }]}>暂无可用入口</Text> : null}
            {editing ? <Pressable accessibilityRole="button" onPress={() => void reset()} disabled={saving} style={styles.resetButton}><Text style={{ color: theme.colors.accent }}>恢复默认顺序</Text></Pressable> : null}
          </Animated.ScrollView>
        </GestureDetector>
      </Animated.View>
    </GestureDetector>
  </View>
}

const styles = StyleSheet.create({
  provider: { flex: 1 },
  inactive: { opacity: 0 },
  backdropArea: { position: 'absolute', top: 0, left: 0, right: 0 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17, 24, 39, 0.32)' },
  sheet: { position: 'absolute', left: 0, right: 0, overflow: 'hidden', borderTopWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 13, paddingBottom: 6 },
  handleRow: { alignItems: 'center', paddingVertical: 8 },
  handle: { width: 42, height: 4, borderRadius: 2 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 3, paddingBottom: 11 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  title: { fontSize: 23, fontWeight: '800', marginTop: 2 },
  edit: { fontSize: 13, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 8 },
  close: { fontSize: 30, lineHeight: 32, paddingHorizontal: 4 },
  saveMessage: { fontSize: 11, paddingHorizontal: 3, paddingBottom: 7 },
  gridViewport: { flex: 1, minHeight: 0 },
  gridScroll: { paddingBottom: 16, flexGrow: 1 },
  loading: { paddingVertical: 24 },
  error: { paddingVertical: 16, fontSize: 13, lineHeight: 20 },
  qaDiagnostic: { fontSize: 9, lineHeight: 13, textAlign: 'center', paddingBottom: 4 },
  empty: { paddingVertical: 20, fontSize: 13, textAlign: 'center' },
  gridRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8, marginBottom: 2 },
  gridSpacer: { flex: 1, minWidth: 0 },
  entry: { flex: 1, minWidth: 0, paddingVertical: 1 },
  entryPress: { height: 78, paddingVertical: 3, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', gap: 1, minWidth: 0, borderRadius: 8 },
  entryIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', flexShrink: 0 },
  iconGlyph: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  entryLabel: { width: '100%', height: 35, paddingTop: 3, fontSize: 12, lineHeight: 16, fontWeight: '600', textAlign: 'center', textAlignVertical: 'top', includeFontPadding: false },
  editActions: { minHeight: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  resetButton: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  iconFallback: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 6 },
})
