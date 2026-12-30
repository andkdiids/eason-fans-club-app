import { getUserFacingErrorMessage } from '@/src/api/client'
import * as ImagePicker from 'expo-image-picker'
import { useRouter } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, AppState, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import { BeethovenSheet } from '@/src/features/beethoven/BeethovenSheet'
import { GridCanvas, type EditorTool } from '@/src/features/beethoven/GridCanvas'
import { useBeethovenSession } from '@/src/features/beethoven/session'
import { applyCellPatches, createCellPatches, pushHistory, type HistoryEntry } from '@/src/features/beethoven/core/history'
import { floodFill } from '@/src/features/beethoven/core/grid'
import { clearLocalBeethovenDraft, writeLocalBeethovenDraft } from '@/src/features/beethoven/core/local-draft'
import { referenceLayerFromStack } from '@/src/features/beethoven/core/renderer'
import { makePersistentReference } from '@/src/features/beethoven/core/reference-upload'
import { saveBeethovenProject } from '@/src/features/beethoven/core/save-project'
import { EMPTY_CELL } from '@/src/features/beethoven/core/types'
import type { BeadProjectData, BeadReferenceLayer } from '@/src/features/beethoven/core/types'

type SheetName = 'more' | 'color' | 'reference' | 'exit' | null
const TOOLS: { id: EditorTool | 'color' | 'reference' | 'undo' | 'redo'; label: string; glyph: string }[] = [
  { id: 'brush', label: '画笔', glyph: '✎' },
  { id: 'fill', label: '填色', glyph: '◩' },
  { id: 'eraser', label: '橡皮', glyph: '⌫' },
  { id: 'color', label: '颜色', glyph: '●' },
  { id: 'reference', label: '参考', glyph: '▧' },
  { id: 'undo', label: '撤销', glyph: '↶' },
  { id: 'redo', label: '重做', glyph: '↷' },
]

export default function BeethovenEditorScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { session, setSession,ownerId,isCurrent } = useBeethovenSession()
  const { status } = useAuth()
  const [tool, setTool] = useState<EditorTool>('brush')
  const [selectedColor, setSelectedColor] = useState(0)
  const [sheet, setSheet] = useState<SheetName>(null)
  const [saving, setSaving] = useState(false)
  const [busyReference, setBusyReference] = useState(false)
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false })
  const past = useRef<HistoryEntry[]>([])
  const future = useRef<HistoryEntry[]>([])
  const refreshHistory = useCallback(() => setHistoryState({ canUndo: past.current.length > 0, canRedo: future.current.length > 0 }), [])
  const strokeBefore = useRef<number[] | null>(null)
  const strokeBeforeCompleted=useRef<number[]>([])
  const strokeWasDirty = useRef(false)
  const sessionRef = useRef(session)
  const exitRef = useRef<() => void>(() => undefined)

  useEffect(() => { sessionRef.current = session }, [session])

  useEffect(() => {
    if (!session) return
    const timer = setTimeout(() => {
      try {
        writeLocalBeethovenDraft(ownerId,{ id: session.id, title: session.title, description:session.description, physicalCoverImage:session.physicalCoverImage, data: session.data, updatedAt: new Date().toISOString() })
      } catch {
        // The in-memory canvas remains usable when local storage is unavailable.
      }
    }, 450)
    return () => clearTimeout(timer)
  }, [session,ownerId])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        const current = sessionRef.current
        if (current) {
          try { writeLocalBeethovenDraft(ownerId,{ id: current.id, title: current.title, description:current.description, physicalCoverImage:current.physicalCoverImage, data: current.data, updatedAt: new Date().toISOString() }) } catch {}
        }
      }
    })
    return () => subscription.remove()
  }, [ownerId])

  const commitData = useCallback((data: BeadProjectData, dirty = true,preserveProgress=false) => {
    const current = sessionRef.current
    if (!current) return
    if(!preserveProgress&&data.pattern.cells!==current.data.pattern.cells)data={...data,completed:data.completed.filter(index=>data.pattern.cells[index]!==EMPTY_CELL&&data.pattern.cells[index]===current.data.pattern.cells[index])}
    const next = { ...current, data, dirty, updatedAt: new Date().toISOString() }
    sessionRef.current = next
    setSession(next)
  }, [setSession])

  const record = useCallback((label: string, before: readonly number[], after: readonly number[]) => {
    const patches = createCellPatches(before, after)
    if (!patches.length) return
    past.current = pushHistory(past.current, { label, patches })
    future.current = []
    refreshHistory()
  }, [refreshHistory])

  const onStrokeStart = useCallback(() => {
    const current = sessionRef.current
    if (!current) return
    strokeBefore.current = [...current.data.pattern.cells]
    strokeBeforeCompleted.current=[...current.data.completed]
    strokeWasDirty.current = current.dirty
  }, [])

  const onCell = useCallback((index: number, action: 'brush' | 'eraser' | 'fill') => {
    const current = sessionRef.current
    if (!current || index < 0) return
    const cells = current.data.pattern.cells
    const next = action === 'fill'
      ? floodFill(cells, current.data.pattern.width, current.data.pattern.height, index, selectedColor)
      : [...cells]
    if (action !== 'fill') next[index] = action === 'eraser' ? EMPTY_CELL : selectedColor
    if (next[index] === cells[index] && (action !== 'fill' || next.every((value, item) => value === cells[item]))) return
    if (action === 'fill') record('填色', cells, next)
    commitData({ ...current.data, pattern: { ...current.data.pattern, cells: next } })
  }, [commitData, record, selectedColor])

  const onStrokeEnd = useCallback((cancelled: boolean) => {
    const before = strokeBefore.current
    const current = sessionRef.current
    strokeBefore.current = null
    if (!before || !current) return
    if (cancelled) {
      commitData({ ...current.data, completed:strokeBeforeCompleted.current, pattern: { ...current.data.pattern, cells: before } }, strokeWasDirty.current,true)
      return
    }
    record(tool === 'eraser' ? '擦除' : '绘制', before, current.data.pattern.cells)
  }, [commitData, record, tool])

  const undo = useCallback(() => {
    const current = sessionRef.current
    const entry = past.current.pop()
    if (!current || !entry) return
    future.current = [...future.current, entry]
    commitData({ ...current.data, pattern: { ...current.data.pattern, cells: applyCellPatches(current.data.pattern.cells, entry.patches, 'undo') } })
    refreshHistory()
  }, [commitData, refreshHistory])

  const redo = useCallback(() => {
    const current = sessionRef.current
    const entry = future.current.pop()
    if (!current || !entry) return
    past.current = pushHistory(past.current, entry)
    commitData({ ...current.data, pattern: { ...current.data.pattern, cells: applyCellPatches(current.data.pattern.cells, entry.patches, 'redo') } })
    refreshHistory()
  }, [commitData, refreshHistory])

  const saveProject = useCallback(async () => {
    const current = sessionRef.current
    if (!current) return
    if (status !== 'authenticated') {
      Alert.alert('需要登录', '登录后可以把可继续编辑的项目保存到云端。本机草稿仍会自动保存。')
      return
    }
    setSaving(true)
    try {
      const result = await saveBeethovenProject({ projectId: current.id, ownerId, current:isCurrent, title: current.title, description:current.description, physicalCoverImage:current.physicalCoverImage, data: current.data })
      if(!isCurrent())return
      const next = { ...current, id: result.project.id, data: result.data, dirty: false, updatedAt: result.project.updatedAt }
      sessionRef.current = next
      setSession(next)
      writeLocalBeethovenDraft(ownerId,{ id: next.id, title: next.title, description:next.description, physicalCoverImage:next.physicalCoverImage, data: next.data, updatedAt: next.updatedAt })
      Alert.alert('已保存', '作品已保存为可继续编辑的拼豆项目。')
    } catch (error) {
      Alert.alert('保存失败', getUserFacingErrorMessage(error, '网络不稳定，作品仍保存在本机草稿中。'))
    } finally {
      setSaving(false)
    }
  }, [setSession, status,ownerId,isCurrent])

  const askToExit = useCallback(() => {
    const current = sessionRef.current
    if (!current?.dirty) {
      router.back()
      return
    }
    setSheet('exit')
  }, [router])

  useEffect(() => {
    exitRef.current = askToExit
  }, [askToExit])

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      exitRef.current()
      return true
    })
    return () => subscription.remove()
  }, [])

  const finishDiscard = () => {
    clearLocalBeethovenDraft(ownerId)
    setSheet(null)
    setSession(null)
    router.back()
  }

  const saveAndExit = async () => {
    setSheet(null)
    try {
      const current = sessionRef.current
      if (current && status === 'authenticated'&&isCurrent()) {
        setSaving(true)
        const result = await saveBeethovenProject({
          projectId: current.id, ownerId, current:isCurrent,
          title:current.title,description:current.description,physicalCoverImage:current.physicalCoverImage,data:current.data,
        })
        if(!isCurrent())return
      const next = { ...current, id: result.project.id, data: result.data, dirty: false, updatedAt: result.project.updatedAt }
        sessionRef.current = next
        setSession(next)
        writeLocalBeethovenDraft(ownerId,{ id: next.id, title: next.title, description:next.description, physicalCoverImage:next.physicalCoverImage, data: next.data, updatedAt: next.updatedAt })
      }
      router.back()
    } catch (error) {
      Alert.alert('保存失败', getUserFacingErrorMessage(error, '本机草稿仍保留。'))
    } finally {
      setSaving(false)
    }
  }

  const chooseReference = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 })
      if (!isCurrent()||result.canceled || !result.assets[0] || !sessionRef.current) return
      setBusyReference(true)
      const asset = result.assets[0]
      const localUri = await makePersistentReference(asset.uri,ownerId,isCurrent)
      const current = sessionRef.current
      if(!current||!isCurrent())return
      const oldLayer = referenceLayerFromStack(current.data.layers)
      const reference: BeadReferenceLayer = {
        id: 'reference',
        kind: 'reference-image',
        name: '参考图',
        visible: true,
        opacity: oldLayer?.opacity ?? 45,
        imageUrl: localUri,
        transform: oldLayer?.transform ?? { x: 0, y: 0, scale: 1, rotation: 0 },
        naturalWidth: asset.width,
        naturalHeight: asset.height,
      }
      commitData({
        ...current.data,
        layers: { ...current.data.layers, layers: oldLayer
          ? current.data.layers.layers.map((layer) => layer.kind === 'reference-image' ? reference : layer)
          : [...current.data.layers.layers, reference] },
      })
      setSheet(null)
    } catch (error) {
      Alert.alert('参考图添加失败', getUserFacingErrorMessage(error, '请重试，当前作品不会丢失。'))
    } finally {
      setBusyReference(false)
    }
  }

  const updateReference = (update: (layer: BeadReferenceLayer) => BeadReferenceLayer) => {
    const current = sessionRef.current
    if (!current) return
    const oldLayer = referenceLayerFromStack(current.data.layers)
    if (!oldLayer) return
    commitData({
      ...current.data,
      layers: { ...current.data.layers, layers: current.data.layers.layers.map((layer) => layer.kind === 'reference-image' ? update(layer) : layer) },
    })
  }

  const reference = session ? referenceLayerFromStack(session.data.layers) : undefined
  const palette = session?.data.pattern.palette || []
  const canUndo = historyState.canUndo
  const canRedo = historyState.canRedo

  if (!session) {
    return <Screen><View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /></View></Screen>
  }

  return (
    <Screen edges={['top']} style={styles.screen}>
      <View style={[styles.topBar, { borderBottomColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回，检查未保存更改" onPress={askToExit} style={styles.topButton}>
          <Text style={[styles.topGlyph, { color: theme.colors.text }]}>‹</Text>
        </Pressable>
        <View style={styles.titleWrap}>
          <Text numberOfLines={1} style={[styles.topTitle, { color: theme.colors.text }]}>{session.title}</Text>
          <Text style={[styles.topSubtitle, { color: session.dirty ? theme.colors.accent : theme.colors.textMuted }]}>{session.dirty ? '未保存更改' : '已保存'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="更多作品操作" onPress={() => setSheet('more')} style={styles.topButton}>
          <Text style={[styles.moreGlyph, { color: theme.colors.text }]}>···</Text>
        </Pressable>
      </View>

      <View style={styles.canvasWrap}>
        <GridCanvas data={session.data} tool={tool} onStrokeStart={onStrokeStart} onCell={onCell} onStrokeEnd={onStrokeEnd} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.toolbar, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border }]} contentContainerStyle={styles.toolbarContent}>
        {TOOLS.map((item) => {
          const active = tool === item.id
          const disabled = item.id === 'undo' ? !canUndo : item.id === 'redo' ? !canRedo : false
          const onPress = () => {
            if (item.id === 'undo') { undo(); return }
            if (item.id === 'redo') { redo(); return }
            if (item.id === 'color') { setSheet('color'); return }
            if (item.id === 'reference') { setSheet('reference'); return }
            setTool(item.id)
          }
          return (
            <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.tool, active && styles.toolActive, { borderColor: active ? theme.colors.accent : 'transparent', opacity: disabled ? 0.35 : pressed ? 0.68 : 1 }]}>
              <Text style={[styles.toolGlyph, { color: active ? theme.colors.accent : theme.colors.text }]}>{item.id === 'color' ? '●' : item.glyph}</Text>
              <Text style={[styles.toolLabel, { color: active ? theme.colors.accent : theme.colors.textMuted }]}>{item.label}</Text>
            </Pressable>
          )
        })}
      </ScrollView>

      <BeethovenSheet visible={sheet === 'more'} title="作品" onClose={() => setSheet(null)}>
        {saving ? <ActivityIndicator color={theme.colors.accent} /> : null}
        <SheetAction label="保存项目" detail="保存可继续编辑的拼豆网格与参考图" disabled={saving} onPress={() => { setSheet(null); void saveProject() }} />
        <SheetAction label="完成预览" detail="查看按图纸原始尺寸导出的作品" onPress={() => { setSheet(null); router.push('/beethoven/preview') }} />
        <SheetAction label="制作模式" detail="按照色号标记已完成拼豆，保留原始图纸" onPress={()=>{setSheet(null);router.push("/beethoven/craft" as never)}} />
        <SheetAction label="提交创作广场" detail="预览作品并提交公开审核" onPress={() => {setSheet(null);router.push("/beethoven/preview")}} />
      </BeethovenSheet>

      <BeethovenSheet visible={sheet === 'color'} title="选择颜色" onClose={() => setSheet(null)}>
        <Text style={[styles.sheetNote, { color: theme.colors.textMuted }]}>MARD 221 色板 · 当前颜色 {palette[selectedColor]?.code || '—'}</Text>
        <View style={styles.paletteGrid}>
          {palette.map((color, index) => (
            <Pressable key={color.code + index} accessibilityRole="button" accessibilityLabel={'颜色 ' + color.code + ' ' + color.name} accessibilityState={{ selected: selectedColor === index }} onPress={() => { setSelectedColor(index); setSheet(null) }} style={[styles.swatch, { backgroundColor: color.hex, borderColor: selectedColor === index ? theme.colors.accent : theme.colors.border }]}>
              {selectedColor === index ? <Text style={[styles.swatchCheck, { color: color.rgb.r + color.rgb.g + color.rgb.b < 370 ? '#fff' : '#142536' }]}>✓</Text> : null}
            </Pressable>
          ))}
        </View>
      </BeethovenSheet>

      <BeethovenSheet visible={sheet === 'reference'} title="参考图" onClose={() => setSheet(null)}>
        {reference?.imageUrl ? (
          <>
            <SheetAction label={reference.visible ? '隐藏参考图' : '显示参考图'} detail="参考图与拼豆网格分开保存，导出时不包含参考图" onPress={() => updateReference((layer) => ({ ...layer, visible: !layer.visible }))} />
            <View style={styles.referenceControl}>
              <Text style={[styles.referenceLabel, { color: theme.colors.text }]}>透明度 {reference.opacity}%</Text>
              <View style={styles.stepper}>
                <StepButton label="减少透明度" value="−" onPress={() => updateReference((layer) => ({ ...layer, opacity: Math.max(0, layer.opacity - 10) }))} />
                <StepButton label="增加透明度" value="＋" onPress={() => updateReference((layer) => ({ ...layer, opacity: Math.min(100, layer.opacity + 10) }))} />
              </View>
            </View>
            <View style={styles.referenceControl}>
              <Text style={[styles.referenceLabel, { color: theme.colors.text }]}>缩放 {reference.transform.scale.toFixed(1)}×</Text>
              <View style={styles.stepper}>
                <StepButton label="缩小参考图" value="−" onPress={() => updateReference((layer) => ({ ...layer, transform: { ...layer.transform, scale: Math.max(0.25, Number((layer.transform.scale - 0.1).toFixed(1))) } }))} />
                <StepButton label="放大参考图" value="＋" onPress={() => updateReference((layer) => ({ ...layer, transform: { ...layer.transform, scale: Math.min(4, Number((layer.transform.scale + 0.1).toFixed(1))) } }))} />
              </View>
            </View>
            <View style={styles.referenceControl}>
              <Text style={[styles.referenceLabel, { color: theme.colors.text }]}>旋转 {reference.transform.rotation}°</Text>
              <View style={styles.stepper}>
                <StepButton label="向左旋转参考图" value="−90°" onPress={() => updateReference((layer) => ({ ...layer, transform: { ...layer.transform, rotation: layer.transform.rotation - 90 } }))} />
                <StepButton label="向右旋转参考图" value="＋90°" onPress={() => updateReference((layer) => ({ ...layer, transform: { ...layer.transform, rotation: layer.transform.rotation + 90 } }))} />
              </View>
            </View>
          </>
        ) : <Text style={[styles.sheetNote, { color: theme.colors.textMuted }]}>添加一张单独的参考图；它不会覆盖拼豆网格，也不会出现在最终导出中。</Text>}
        <SheetAction label={busyReference ? '正在读取…' : reference?.imageUrl ? '更换参考图' : '添加参考图'} detail="使用系统相册选择图片" disabled={busyReference} onPress={() => void chooseReference()} />
      </BeethovenSheet>

      <BeethovenSheet visible={sheet === 'exit'} title="退出创作？" onClose={() => setSheet(null)}>
        <Text style={[styles.sheetNote, { color: theme.colors.textMuted }]}>当前更改尚未保存到云端。本机草稿会自动保留。</Text>
        <SheetAction label={status === 'authenticated' ? '保存项目并退出' : '保存本机草稿并退出'} detail={status === 'authenticated' ? '同步到 Web Studio 项目' : '稍后可以从 Studio 首页继续'} disabled={saving} onPress={() => void saveAndExit()} />
        <SheetAction label="放弃更改并退出" detail="删除本机恢复草稿" destructive onPress={finishDiscard} />
        <SheetAction label="继续编辑" onPress={() => setSheet(null)} />
      </BeethovenSheet>
    </Screen>
  )
}

function SheetAction({ label, detail, onPress, disabled = false, destructive = false }: {
  label: string
  detail?: string
  onPress: () => void
  disabled?: boolean
  destructive?: boolean
}) {
  const theme = useAppTheme()
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.sheetAction, { borderBottomColor: theme.colors.border, opacity: disabled ? 0.45 : pressed ? 0.68 : 1 }]}>
      <Text style={[styles.sheetActionTitle, { color: destructive ? theme.colors.danger : theme.colors.text }]}>{label}</Text>
      {detail ? <Text style={[styles.sheetActionDetail, { color: theme.colors.textMuted }]}>{detail}</Text> : null}
    </Pressable>
  )
}

function StepButton({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.stepButton, { borderColor: theme.colors.border, opacity: pressed ? 0.7 : 1 }]}><Text style={{ color: theme.colors.text, fontSize: 15 }}>{value}</Text></Pressable>
}

const styles = StyleSheet.create({
  screen: { backgroundColor: '#FFFFFF' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { minHeight: 52, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center' },
  topButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  topGlyph: { fontSize: 32, lineHeight: 38 },
  moreGlyph: { fontSize: 24, lineHeight: 30, letterSpacing: 2 },
  titleWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  topTitle: { maxWidth: '82%', fontSize: 15, fontWeight: '700' },
  topSubtitle: { fontSize: 10 },
  canvasWrap: { flex: 1, minHeight: 100 },
  toolbar: { maxHeight: 72, borderTopWidth: StyleSheet.hairlineWidth },
  toolbarContent: { minHeight: 68, alignItems: 'center', paddingHorizontal: 7, gap: 3 },
  tool: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 6, gap: 2 },
  toolActive: { backgroundColor: 'rgba(27,104,166,0.08)' },
  toolGlyph: { fontSize: 20, lineHeight: 24 },
  toolLabel: { fontSize: 10 },
  sheetNote: { fontSize: 13, lineHeight: 19 },
  paletteGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  swatch: { width: '12%', aspectRatio: 1, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  swatchCheck: { fontSize: 12, fontWeight: '700' },
  sheetAction: { minHeight: 54, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  sheetActionTitle: { fontSize: 15, fontWeight: '600' },
  sheetActionDetail: { marginTop: 3, fontSize: 12, lineHeight: 17 },
  referenceControl: { flexDirection: 'row', minHeight: 48, alignItems: 'center', justifyContent: 'space-between' },
  referenceLabel: { fontSize: 14, fontWeight: '500' },
  stepper: { flexDirection: 'row', gap: 8 },
  stepButton: { minWidth: 44, height: 40, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
})
