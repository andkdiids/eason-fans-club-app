import { randomUUID } from 'expo-crypto'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'
import { BeethovenSheet, StudioAction } from '@/src/features/beethoven/BeethovenSheet'
import { useBeethovenSession } from '@/src/features/beethoven/session'
import { generatePatternFromNativeImage } from '@/src/features/beethoven/core/native-image'
import { createDefaultLayerStack, defaultBeadSettings } from '@/src/features/beethoven/core/compat'
import { getPalette } from '@/src/features/beethoven/core/palette'
import { CURRENT_BEAD_PROJECT_VERSION, type BeadSettings } from '@/src/features/beethoven/core/types'

const BOARD_PRESETS = [[29, 29], [58, 29], [58, 58], [87, 58], [87, 87], [102, 102]] as const
const CROP_RATIOS: BeadSettings['cropRatio'][] = ['free', '1:1', '4:3', '3:4', '16:9', '9:16']
const COLOR_LIMITS: BeadSettings['maxColors'][] = [8, 12, 16, 24, 32, 0]

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

function ratioLabel(value: BeadSettings['cropRatio']) {
  return value === 'free' ? '自由' : value
}

export default function BeethovenPrepareScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const params = useLocalSearchParams<{ uri?: string; width?: string; height?: string; mimeType?: string }>()
  const { setSession,isCurrent } = useBeethovenSession()
  const uri = param(params.uri)
  const sourceWidth = Number(param(params.width) || 0)
  const sourceHeight = Number(param(params.height) || 0)
  const [settings, setSettings] = useState<BeadSettings>(defaultBeadSettings)
  const [sheet, setSheet] = useState<'size' | 'crop' | 'colors' | null>(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const previewSource = useMemo(() => uri ? { uri } : undefined, [uri])

  const generate = async () => {
    if (!isCurrent()) return
    if (!uri) {
      setError('没有收到可处理的图片，请返回重新选择。')
      return
    }
    setProcessing(true)
    setError(null)
    try {
      const palette = getPalette(settings.brand, settings.series, settings.paletteMode)
      const pattern = await generatePatternFromNativeImage(uri, sourceWidth, sourceHeight, settings, palette)
      if (!isCurrent()) return
      const title = param(params.mimeType) ? '未命名作品' : '未命名作品'
      setSession({
        id: 'native-beethoven-' + randomUUID(),
        title,
        dirty: true,
        updatedAt: new Date().toISOString(),
        data: {
          version: CURRENT_BEAD_PROJECT_VERSION,
          tool: 'beads',
          settings,
          pattern,
          completed: [],
          layers: createDefaultLayerStack(),
        },
      })
      router.push('/beethoven/editor')
    } catch (generationError) {
      setError(getUserFacingErrorMessage(generationError, '图纸生成失败，请重试。'))
    } finally {
      setProcessing(false)
    }
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={[styles.topBar, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" disabled={processing} onPress={() => router.back()} hitSlop={8} style={styles.backButton}>
          <Text style={[styles.back, { color: theme.colors.text }]}>‹</Text>
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.colors.text }]}>准备图纸</Text>
        <View style={styles.backButton} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.imageFrame, { backgroundColor: theme.colors.surfaceMuted }]}>
          {previewSource ? <Image source={previewSource} resizeMode="contain" style={styles.image} /> : <Text style={{ color: theme.colors.textMuted }}>图片无法读取</Text>}
        </View>
        <Text style={[styles.imageNote, { color: theme.colors.textMuted }]}>原图只用于生成；项目保存拼豆网格，可继续逐格编辑。</Text>

        <Pressable accessibilityRole="button" onPress={() => setSheet('size')} style={[styles.settingRow, { borderBottomColor: theme.colors.border }]}>
          <View><Text style={[styles.settingLabel, { color: theme.colors.text }]}>图纸规格</Text><Text style={[styles.settingDetail, { color: theme.colors.textMuted }]}>保持 Web 项目的网格尺寸</Text></View>
          <Text style={[styles.settingValue, { color: theme.colors.accent }]}>{settings.width} × {settings.height}　›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setSheet('crop')} style={[styles.settingRow, { borderBottomColor: theme.colors.border }]}>
          <View><Text style={[styles.settingLabel, { color: theme.colors.text }]}>裁切比例</Text><Text style={[styles.settingDetail, { color: theme.colors.textMuted }]}>居中裁切，可缩放和旋转</Text></View>
          <Text style={[styles.settingValue, { color: theme.colors.accent }]}>{ratioLabel(settings.cropRatio)}　›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setSheet('colors')} style={[styles.settingRow, { borderBottomColor: theme.colors.border }]}>
          <View><Text style={[styles.settingLabel, { color: theme.colors.text }]}>颜色数量</Text><Text style={[styles.settingDetail, { color: theme.colors.textMuted }]}>匹配 MARD 221 色板</Text></View>
          <Text style={[styles.settingValue, { color: theme.colors.accent }]}>{settings.maxColors || '全部'}　›</Text>
        </Pressable>

        {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
        {processing ? (
          <View style={styles.processing}>
            <ActivityIndicator color={theme.colors.accent} />
            <Text style={[styles.processingText, { color: theme.colors.textMuted }]}>正在生成拼豆图纸…</Text>
          </View>
        ) : (
          <StudioAction label={error ? '重试生成' : '生成图纸'} onPress={() => void generate()} />
        )}
      </ScrollView>

      <BeethovenSheet visible={sheet === 'size'} title="图纸规格" onClose={() => setSheet(null)}>
        <Text style={[styles.sheetNote, { color: theme.colors.textMuted }]}>每个格子代表一颗拼豆，最多 102 × 102。</Text>
        <View style={styles.optionList}>
          {BOARD_PRESETS.map(([width, height]) => (
            <Pressable key={width + 'x' + height} accessibilityRole="button" accessibilityState={{ selected: settings.width === width && settings.height === height }} onPress={() => { setSettings((current) => ({ ...current, width, height })); setSheet(null) }} style={[styles.option, { borderBottomColor: theme.colors.border }]}>
              <Text style={[styles.optionLabel, { color: theme.colors.text }]}>{width} × {height}</Text>
              <Text style={[styles.optionCheck, { color: theme.colors.accent }]}>{settings.width === width && settings.height === height ? '✓' : ''}</Text>
            </Pressable>
          ))}
        </View>
      </BeethovenSheet>

      <BeethovenSheet visible={sheet === 'crop'} title="图片取景" onClose={() => setSheet(null)}>
        <View style={styles.optionList}>
          {CROP_RATIOS.map((ratio) => (
            <Pressable key={ratio} accessibilityRole="button" accessibilityState={{ selected: settings.cropRatio === ratio }} onPress={() => { setSettings((current) => ({ ...current, cropRatio: ratio })); setSheet(null) }} style={[styles.option, { borderBottomColor: theme.colors.border }]}>
              <Text style={[styles.optionLabel, { color: theme.colors.text }]}>{ratioLabel(ratio)}</Text>
              <Text style={[styles.optionCheck, { color: theme.colors.accent }]}>{settings.cropRatio === ratio ? '✓' : ''}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.sheetNote, { color: theme.colors.textMuted }]}>取景变换与 Web 编辑器一致</Text>
        <SettingStepper label="缩放" value={settings.cropZoom.toFixed(2) + '×'}
          onDecrease={() => setSettings((current) => ({ ...current, cropZoom: Math.max(1, Number((current.cropZoom - 0.1).toFixed(2))) }))}
          onIncrease={() => setSettings((current) => ({ ...current, cropZoom: Math.min(2.5, Number((current.cropZoom + 0.1).toFixed(2))) }))} />
        <SettingStepper label="水平位置" value={String(settings.cropX)}
          onDecrease={() => setSettings((current) => ({ ...current, cropX: Math.max(-100, current.cropX - 10) }))}
          onIncrease={() => setSettings((current) => ({ ...current, cropX: Math.min(100, current.cropX + 10) }))} />
        <SettingStepper label="垂直位置" value={String(settings.cropY)}
          onDecrease={() => setSettings((current) => ({ ...current, cropY: Math.max(-100, current.cropY - 10) }))}
          onIncrease={() => setSettings((current) => ({ ...current, cropY: Math.min(100, current.cropY + 10) }))} />
        <SettingStepper label="旋转" value={settings.rotation + '°'}
          onDecrease={() => setSettings((current) => ({ ...current, rotation: Math.max(-180, current.rotation - 15) }))}
          onIncrease={() => setSettings((current) => ({ ...current, rotation: Math.min(180, current.rotation + 15) }))} />
      </BeethovenSheet>

      <BeethovenSheet visible={sheet === 'colors'} title="颜色数量" onClose={() => setSheet(null)}>
        <Text style={[styles.sheetNote, { color: theme.colors.textMuted }]}>使用 Web 当前相同的色彩量化与 MARD 221 色板。</Text>
        <View style={styles.optionList}>
          {COLOR_LIMITS.map((count) => (
            <Pressable key={count} accessibilityRole="button" accessibilityState={{ selected: settings.maxColors === count }} onPress={() => { setSettings((current) => ({ ...current, maxColors: count })); setSheet(null) }} style={[styles.option, { borderBottomColor: theme.colors.border }]}>
              <Text style={[styles.optionLabel, { color: theme.colors.text }]}>{count || '全部'}</Text>
              <Text style={[styles.optionCheck, { color: theme.colors.accent }]}>{settings.maxColors === count ? '✓' : ''}</Text>
            </Pressable>
          ))}
        </View>
      </BeethovenSheet>
    </Screen>
  )
}

function SettingStepper({ label, value, onDecrease, onIncrease }: { label: string; value: string; onDecrease: () => void; onIncrease: () => void }) {
  const theme = useAppTheme()
  return (
    <View style={styles.stepperRow}>
      <Text style={[styles.stepperLabel, { color: theme.colors.text }]}>{label} <Text style={{ color: theme.colors.textMuted }}>{value}</Text></Text>
      <View style={styles.stepperButtons}>
        <Pressable accessibilityRole="button" accessibilityLabel={label + '减少'} onPress={onDecrease} style={[styles.stepperButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>−</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={label + '增加'} onPress={onIncrease} style={[styles.stepperButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>＋</Text></Pressable>
      </View>
    </View>
  )
}
const styles = StyleSheet.create({
  topBar: { minHeight: 50, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 44, height: 44, justifyContent: 'center' },
  back: { fontSize: 32, lineHeight: 36 },
  topTitle: { fontSize: 16, fontWeight: '700' },
  content: { padding: 20, paddingBottom: 36, gap: 16 },
  imageFrame: { height: 300, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  imageNote: { fontSize: 12, lineHeight: 18, marginTop: -7 },
  settingRow: { minHeight: 62, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  settingLabel: { fontSize: 14, fontWeight: '600' },
  settingDetail: { fontSize: 12, marginTop: 4 },
  settingValue: { fontSize: 13, fontWeight: '600' },
  error: { fontSize: 13, lineHeight: 19 },
  processing: { minHeight: 48, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  processingText: { fontSize: 14 },
  sheetNote: { fontSize: 13, lineHeight: 19 },
  stepperRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperLabel: { fontSize: 14, fontWeight: '600' },
  stepperButtons: { flexDirection: 'row', gap: 8 },
  stepperButton: { width: 44, height: 40, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  optionList: { gap: 0 },
  option: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionLabel: { fontSize: 15 },
  optionCheck: { width: 28, textAlign: 'right', fontSize: 18 },
})
