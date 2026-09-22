import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { ecenterApi } from '@/src/api/ecenter'
import { useAuth } from '@/src/auth/AuthProvider'
import { canLoadAuthenticatedData, isAuthRestoring } from '@/src/auth/lifecycle'
import { classifyEcenterFeature, getEcenterRoute, type EcenterEntryKind, type MobileEcenterFeature } from '@/src/lib/phase6a'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

type EcenterContextValue = {
  open: () => void
  close: () => void
  isOpen: boolean
}

const EcenterContext = createContext<EcenterContextValue | null>(null)

export function EcenterProvider({ children }: PropsWithChildren) {
  const [isOpen, setIsOpen] = useState(false)
  const value = useMemo<EcenterContextValue>(() => ({
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    isOpen,
  }), [isOpen])
  return <EcenterContext.Provider value={value}>{children}<EcenterSheet /></EcenterContext.Provider>
}

function useEcenter() {
  const value = useContext(EcenterContext)
  if (!value) throw new Error('useEcenter must be used within EcenterProvider')
  return value
}

export function EcenterTabButton({ onLongPress, style, testID }: { onLongPress?: (event: GestureResponderEvent) => void; style?: StyleProp<ViewStyle>; testID?: string }) {
  const theme = useAppTheme()
  const { open, isOpen } = useEcenter()
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel="E院中心"
    accessibilityState={{ expanded: isOpen }}
    onLongPress={onLongPress}
    onPress={open}
    testID={testID || 'tab-e-center'}
    style={({ pressed }) => [styles.tabButton, style, { opacity: pressed ? 0.7 : 1 }]}
  >
    <View style={styles.tabIconSlot}><Text style={[styles.centerGlyph, { color: isOpen ? theme.colors.accent : theme.colors.textMuted }]}>⊞</Text></View>
    <Text style={[styles.tabLabel, { color: isOpen ? theme.colors.accent : theme.colors.textMuted }]}>E院中心</Text>
  </Pressable>
}

function entryStatus(kind: EcenterEntryKind) {
  if (kind === 'admin-only') return '后台入口'
  if (kind === 'route-correction') return '移动端记录页'
  if (kind === 'deferred') return '即将接入'
  return null
}

function EcenterEntry({ feature, onNavigate }: { feature: MobileEcenterFeature; onNavigate: (feature: MobileEcenterFeature) => void }) {
  const theme = useAppTheme()
  const kind = classifyEcenterFeature(feature)
  const status = entryStatus(kind)
  const enabled = Boolean(getEcenterRoute(feature))
  return <Pressable
    accessibilityRole="button"
    accessibilityState={{ disabled: !enabled }}
    disabled={!enabled}
    onPress={() => onNavigate(feature)}
    testID={`ecenter-entry-${feature.featureKey}`}
    style={({ pressed }) => [styles.entry, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: pressed ? 0.72 : enabled ? 1 : 0.58 }]}
  >
    <View style={[styles.entryIcon, { backgroundColor: theme.colors.accentSoft }]}><Text style={[styles.entryIconText, { color: theme.colors.accent }]}>{feature.icon ? feature.icon.slice(0, 1).toUpperCase() : '•'}</Text></View>
    <View style={styles.entryCopy}><Text style={[styles.entryLabel, { color: theme.colors.text }]}>{feature.label}</Text>{status ? <Text style={[styles.entryStatus, { color: theme.colors.textMuted }]}>{status}</Text> : null}</View>
    {enabled ? <Text style={[styles.entryArrow, { color: theme.colors.accent }]}>›</Text> : null}
  </Pressable>
}

function EcenterSheet() {
  const theme = useAppTheme()
  const router = useRouter()
  const { isOpen, close } = useEcenter()
  const { status, authReady } = useAuth()
  const [features, setFeatures] = useState<MobileEcenterFeature[]>([])
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    if (isAuthRestoring(status) || !authReady) {
      setLoading(false)
      setErrorMessage(null)
      return
    }
    if (!canLoadAuthenticatedData(status, authReady)) {
      setLoading(false)
      setErrorMessage('请先登录')
      return
    }
    let active = true
    setLoading(true)
    setErrorMessage(null)
    void ecenterApi.list().then((next) => {
      if (active) setFeatures(next.filter((feature) => feature.showInCenter !== false && feature.hidden !== true && feature.isEnabled !== false))
    }).catch((error: unknown) => {
      if (!active) return
      if (error instanceof ApiError && error.status === 401 && status === 'authenticated') {
        setErrorMessage('E院中心暂时无法读取，请稍后重试。')
        return
      }
      setErrorMessage(error instanceof ApiError ? error.message : 'E院中心暂时无法读取')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [authReady, isOpen, status])

  function navigate(feature: MobileEcenterFeature) {
    const route = getEcenterRoute(feature)
    if (!route) return
    close()
    router.push(route as never)
  }

  return <Modal visible={isOpen} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
    <Screen edges={['top', 'bottom']} style={styles.modalScreen}>
      <Pressable accessibilityLabel="关闭 E院中心" onPress={close} style={styles.backdrop} />
      <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="e-center-sheet">
        <View style={styles.handleRow}><View style={[styles.handle, { backgroundColor: theme.colors.border }]} /></View>
        <View style={styles.header}>
          <View><Text style={[styles.kicker, { color: theme.colors.accent }]}>EASON FANS CLUB</Text><Text style={[styles.title, { color: theme.colors.text }]}>E院中心</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="关闭 E院中心" onPress={close} testID="e-center-close"><Text style={[styles.close, { color: theme.colors.textMuted }]}>×</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {loading ? <ActivityIndicator color={theme.colors.accent} style={styles.loading} /> : null}
          {errorMessage ? <Text style={[styles.error, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
          {!loading && !errorMessage && features.map((feature) => <EcenterEntry key={feature.featureKey} feature={feature} onNavigate={navigate} />)}
          {!loading && !errorMessage && features.length === 0 ? <Text style={[styles.empty, { color: theme.colors.textMuted }]}>暂无可用入口</Text> : null}
        </ScrollView>
      </View>
    </Screen>
  </Modal>
}

const styles = StyleSheet.create({
  tabButton: { alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: 62, paddingVertical: 2 },
  tabIconSlot: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  centerGlyph: { fontSize: 20, lineHeight: 24, fontWeight: '700' },
  tabLabel: { fontSize: 11, fontWeight: '700', lineHeight: 14, marginTop: 0 },
  modalScreen: { justifyContent: 'flex-end', backgroundColor: 'transparent' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8, 31, 51, 0.38)' },
  sheet: { maxHeight: '82%', minHeight: 280, borderTopWidth: 1, paddingHorizontal: 16, paddingBottom: 6 },
  handleRow: { alignItems: 'center', paddingVertical: 9 },
  handle: { width: 42, height: 4, borderRadius: 2 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12 },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  title: { fontSize: 23, fontWeight: '800', marginTop: 2 },
  close: { fontSize: 30, lineHeight: 32, paddingHorizontal: 4 },
  list: { gap: 8, paddingBottom: 22 },
  loading: { paddingVertical: 24 },
  error: { paddingVertical: 16, fontSize: 13, lineHeight: 20 },
  empty: { paddingVertical: 20, fontSize: 13, textAlign: 'center' },
  entry: { minHeight: 58, flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingHorizontal: 12 },
  entryIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  entryIconText: { fontSize: 15, fontWeight: '800' },
  entryCopy: { flex: 1 },
  entryLabel: { fontSize: 14, fontWeight: '700' },
  entryStatus: { fontSize: 11, marginTop: 3 },
  entryArrow: { fontSize: 24, fontWeight: '400', paddingLeft: 8 },
})
