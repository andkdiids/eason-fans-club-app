import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { ecenterApi } from '@/src/api/ecenter'
import { useAuth } from '@/src/auth/AuthProvider'
import { canLoadAuthenticatedData, isAuthRestoring } from '@/src/auth/lifecycle'
import { classifyEcenterFeature, getEcenterRoute, type EcenterEntryKind, type MobileEcenterFeature } from '@/src/lib/phase6a'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

type EcenterContextValue = { open: () => void; close: () => void; isOpen: boolean }
const EcenterContext = createContext<EcenterContextValue | null>(null)

export function EcenterProvider({ children }: PropsWithChildren) {
  const [isOpen, setIsOpen] = useState(false)
  const value = useMemo<EcenterContextValue>(() => ({ open: () => setIsOpen(true), close: () => setIsOpen(false), isOpen }), [isOpen])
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
  return <Pressable accessibilityRole="button" accessibilityLabel="E院中心" accessibilityState={{ expanded: isOpen }} onLongPress={onLongPress} onPress={open} testID={testID || 'tab-e-center'} style={({ pressed }) => [styles.tabButton, style, { opacity: pressed ? 0.7 : 1 }]}>
    <View style={styles.tabIconSlot}><SymbolView name={{ ios: 'square.grid.2x2', android: 'apps', web: 'apps' }} tintColor={isOpen ? theme.colors.accent : theme.colors.textMuted} size={21} fallback={<View style={[styles.iconFallback, { borderColor: isOpen ? theme.colors.accent : theme.colors.textMuted }]} />} /></View>
    <Text style={[styles.tabLabel, { color: isOpen ? theme.colors.accent : theme.colors.textMuted }]}>E院中心</Text>
  </Pressable>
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

function FeatureIcon({ icon, color, size = 22 }: { icon?: string; color: string; size?: number }) {
  const names = iconNames[icon || ''] || iconNames.archive
  return <SymbolView name={{ ios: names.ios as SFSymbol, android: names.android as AndroidSymbol, web: names.android as AndroidSymbol }} tintColor={color} size={size} fallback={<View style={[styles.iconFallback, { borderColor: color }]} />} />
}

function entryStatus(kind: EcenterEntryKind) {
  if (kind === 'admin-only') return '仅管理员'
  if (kind === 'route-correction') return '移动端记录页'
  if (kind === 'deferred') return '暂未开放'
  return null
}

function EcenterEntry({ feature, editing, onNavigate, onMove, onToggleHidden }: { feature: MobileEcenterFeature; editing: boolean; onNavigate: (feature: MobileEcenterFeature) => void; onMove: (key: string, direction: -1 | 1) => void; onToggleHidden: (key: string) => void }) {
  const theme = useAppTheme()
  const kind = classifyEcenterFeature(feature)
  const status = entryStatus(kind)
  const enabled = Boolean(getEcenterRoute(feature)) && feature.isEnabled !== false && !feature.hidden
  return <View testID={`ecenter-entry-${feature.featureKey}`} style={[styles.entry, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: enabled || editing ? 1 : 0.58 }]}>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !enabled }} disabled={!enabled} onPress={() => onNavigate(feature)} style={styles.entryPress}>
      <View style={[styles.entryIcon, { backgroundColor: theme.colors.accentSoft }]}><FeatureIcon icon={feature.icon} color={theme.colors.accent} size={22} /></View>
      <View style={styles.entryCopy}><Text style={[styles.entryLabel, { color: theme.colors.text }]} numberOfLines={2}>{feature.label}</Text>{status ? <Text style={[styles.entryStatus, { color: theme.colors.textMuted }]}>{status}</Text> : null}</View>
    </Pressable>
    {editing && feature.editable !== false ? <View style={styles.editActions}><Pressable accessibilityLabel={`上移${feature.label}`} onPress={() => onMove(feature.featureKey, -1)}><Text style={{ color: theme.colors.accent }}>↑</Text></Pressable><Pressable accessibilityLabel={`下移${feature.label}`} onPress={() => onMove(feature.featureKey, 1)}><Text style={{ color: theme.colors.accent }}>↓</Text></Pressable>{feature.hideable ? <Pressable accessibilityLabel={`${feature.hidden ? '显示' : '隐藏'}${feature.label}`} onPress={() => onToggleHidden(feature.featureKey)}><Text style={{ color: theme.colors.accent }}>{feature.hidden ? '显示' : '隐藏'}</Text></Pressable> : null}</View> : null}
  </View>
}

function EcenterSheet() {
  const theme = useAppTheme()
  const router = useRouter()
  const { isOpen, close } = useEcenter()
  const { status, authReady } = useAuth()
  const [features, setFeatures] = useState<MobileEcenterFeature[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (isAuthRestoring(status) || !authReady) return
    if (!canLoadAuthenticatedData(status, authReady)) { setErrorMessage('请先登录'); return }
    setLoading(true); setErrorMessage(null)
    try { setFeatures(await ecenterApi.list()) } catch (error: unknown) { setErrorMessage(error instanceof ApiError ? error.message : 'E院中心暂时无法读取') } finally { setLoading(false) }
  }, [authReady, status])

  useEffect(() => { if (isOpen) void load() }, [isOpen, load])

  const visibleFeatures = features.filter((feature) => feature.showInCenter !== false && feature.isEnabled !== false && (!feature.hidden || editing))
  const chunks: MobileEcenterFeature[][] = []
  for (let index = 0; index < visibleFeatures.length; index += 3) chunks.push(visibleFeatures.slice(index, index + 3))

  function navigate(feature: MobileEcenterFeature) {
    const route = getEcenterRoute(feature)
    if (!route) return
    close(); router.push(route as never)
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

  return <Modal visible={isOpen} transparent animationType="slide" onRequestClose={close} statusBarTranslucent><Screen edges={['top', 'bottom']} style={styles.modalScreen}><Pressable accessibilityLabel="关闭 E院中心" onPress={close} style={styles.backdrop} /><View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="e-center-sheet">
    <View style={styles.handleRow}><View style={[styles.handle, { backgroundColor: theme.colors.border }]} /></View>
    <View style={styles.header}><View><Text style={[styles.kicker, { color: theme.colors.accent }]}>EASON FANS CLUB</Text><Text style={[styles.title, { color: theme.colors.text }]}>E院中心</Text></View><View style={styles.headerActions}><Pressable accessibilityRole="button" accessibilityLabel={editing ? '完成编辑 E院中心' : '编辑 E院中心'} onPress={() => { if (editing) void save(); else setEditing(true) }} disabled={saving} testID="e-center-edit"><Text style={[styles.edit, { color: theme.colors.accent }]}>{editing ? (saving ? '保存中…' : '完成') : '编辑'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="关闭 E院中心" onPress={close} testID="e-center-close"><Text style={[styles.close, { color: theme.colors.textMuted }]}>×</Text></Pressable></View></View>
    {saveMessage ? <Text style={[styles.saveMessage, { color: theme.colors.textMuted }]}>{saveMessage}</Text> : null}
    <ScrollView contentContainerStyle={styles.gridScroll} showsVerticalScrollIndicator={false}>{loading ? <ActivityIndicator color={theme.colors.accent} style={styles.loading} /> : null}{errorMessage ? <Text style={[styles.error, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}{!loading && !errorMessage ? chunks.map((chunk, rowIndex) => <View key={`row-${rowIndex}`} style={styles.gridRow}>{chunk.map((feature) => <EcenterEntry key={feature.featureKey} feature={feature} editing={editing} onNavigate={navigate} onMove={move} onToggleHidden={toggleHidden} />)}{chunk.length < 3 ? Array.from({ length: 3 - chunk.length }).map((_, index) => <View key={`empty-${index}`} style={styles.gridSpacer} />) : null}</View>) : null}{!loading && !errorMessage && features.length === 0 ? <Text style={[styles.empty, { color: theme.colors.textMuted }]}>暂无可用入口</Text> : null}{editing ? <Pressable accessibilityRole="button" onPress={() => void reset()} disabled={saving} style={styles.resetButton}><Text style={{ color: theme.colors.accent }}>恢复默认顺序</Text></Pressable> : null}</ScrollView>
  </View></Screen></Modal>
}

const styles = StyleSheet.create({
  tabButton: { alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: 62, paddingVertical: 2 }, tabIconSlot: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 2 }, tabLabel: { fontSize: 11, fontWeight: '700', lineHeight: 14 }, iconFallback: { width: 17, height: 17, borderWidth: 2, borderRadius: 4 },
  modalScreen: { justifyContent: 'flex-end', backgroundColor: 'transparent' }, backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8, 31, 51, 0.42)' }, sheet: { height: '92%', borderTopWidth: 1, paddingHorizontal: 13, paddingBottom: 6 }, handleRow: { alignItems: 'center', paddingVertical: 8 }, handle: { width: 42, height: 4, borderRadius: 2 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 3, paddingBottom: 11 }, headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 }, kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 }, title: { fontSize: 23, fontWeight: '800', marginTop: 2 }, edit: { fontSize: 13, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 8 }, close: { fontSize: 30, lineHeight: 32, paddingHorizontal: 4 }, saveMessage: { fontSize: 11, paddingHorizontal: 3, paddingBottom: 7 }, gridScroll: { paddingBottom: 24 }, loading: { paddingVertical: 24 }, error: { paddingVertical: 16, fontSize: 13, lineHeight: 20 }, empty: { paddingVertical: 20, fontSize: 13, textAlign: 'center' }, gridRow: { flexDirection: 'row', gap: 8, marginBottom: 8 }, gridSpacer: { flex: 1, minWidth: 0 }, entry: { flex: 1, minWidth: 0, minHeight: 116, borderWidth: 1, padding: 8 }, entryPress: { flex: 1, alignItems: 'center', justifyContent: 'center', minWidth: 0 }, entryIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', marginBottom: 8, borderRadius: 12 }, entryCopy: { minWidth: 0, alignItems: 'center' }, entryLabel: { fontSize: 12, fontWeight: '800', textAlign: 'center' }, entryStatus: { fontSize: 10, marginTop: 4, textAlign: 'center' }, editActions: { minHeight: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, resetButton: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 16 },
})
