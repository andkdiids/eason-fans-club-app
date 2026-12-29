import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'
import type { RatingPage, RatingWork } from '@/src/api/ratings'
import { RatingRequestFence } from './model'

export const ui = StyleSheet.create({
  page: { flex: 1 },
  header: { minHeight: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { flex: 1, minWidth: 0, fontSize: 17, lineHeight: 24, fontWeight: '700' },
  content: { paddingHorizontal: 13, paddingVertical: 12, paddingBottom: 26, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 62, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fill: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, lineHeight: 21, fontWeight: '700' },
  meta: { fontSize: 12, lineHeight: 17 },
  body: { fontSize: 14, lineHeight: 21 },
  caption: { fontSize: 11, lineHeight: 16 },
  block: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 11, gap: 9 },
  button: { minHeight: 44, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  buttonText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  compactButton: { minWidth: 43, minHeight: 44, paddingHorizontal: 5 },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 11, borderWidth: 1, borderRadius: 6, fontSize: 14 },
  note: { minHeight: 68, textAlignVertical: 'top', borderWidth: 1, borderRadius: 6, padding: 9, fontSize: 14 },
})
export function RatingPageShell({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  const { colors } = useAppTheme()
  const router = useRouter()
  return <Screen>
    <View style={[ui.header, { borderBottomColor: colors.border }]}>
      <Button label="‹ 返回" accessibilityLabel="返回" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/easmusic' as never)} />
      <Text numberOfLines={1} style={[ui.headerTitle, { color: colors.text }]}>{title}</Text>{right}
    </View>
    {children}
  </Screen>
}
export function Button({ label, onPress, disabled = false, filled = false, compact = false, accessibilityLabel, danger = false }: { label: string; onPress: () => void; disabled?: boolean; filled?: boolean; compact?: boolean; accessibilityLabel?: string; danger?: boolean }) {
  const t = useAppTheme()
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [ui.button, compact && ui.compactButton, filled && { backgroundColor: t.colors.accent }, { opacity: disabled ? 0.45 : pressed ? 0.72 : 1 }]}>
    <Text style={[ui.buttonText, { color: danger ? t.colors.danger : filled ? t.isDark ? '#141414' : '#FFFFFF' : t.colors.accent }]}>{label}</Text>
  </Pressable>
}
export function Tabs<T extends string>({ options, selected, onSelect, compact = false }: { options: readonly { value: T; label: string }[]; selected: T; onSelect: (v: T) => void; compact?: boolean }) {
  const t = useAppTheme()
  return <View style={{ flexDirection: 'row', gap: 3, padding: 2, backgroundColor: t.colors.surfaceMuted, borderRadius: 7 }}>
    {options.map((option) => <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected: option.value === selected }} onPress={() => onSelect(option.value)}
      style={({ pressed }) => [{ flex: 1, minWidth: 0, minHeight: compact ? 40 : 44, borderRadius: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: option.value === selected ? t.colors.accentSoft : 'transparent', opacity: pressed ? 0.7 : 1 }]}>
      <Text style={{ color: option.value === selected ? t.colors.accent : t.colors.textMuted, fontSize: 13, fontWeight: option.value === selected ? '700' : '500', textAlign: 'center' }}>{option.label}</Text>
    </Pressable>)}
  </View>
}
export function Search({ value, onChange, onSearch, placeholder, disabled = false }: { value: string; onChange: (s: string) => void; onSearch: () => void; placeholder: string; disabled?: boolean }) {
  const { colors } = useAppTheme()
  return <View style={ui.line}><TextInput accessibilityLabel={placeholder} value={value} onChangeText={onChange} maxLength={100} returnKeyType="search" onSubmitEditing={onSearch}
    placeholder={placeholder} placeholderTextColor={colors.textMuted} style={[ui.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]} />
    <Button label="搜索" onPress={onSearch} disabled={disabled} filled /></View>
}
export function CoverArt({ work, size = 48 }: { work: Pick<RatingWork, 'coverUrl' | 'fallbackCoverUrl' | 'title'>; size?: number }) {
  const sources = Array.from(new Set([resolveMediaUrl(work.coverUrl), resolveMediaUrl(work.fallbackCoverUrl)].filter((s): s is string => !!s)))
  return <CoverSource key={sources.join('|')} sources={sources} title={work.title} size={size} />
}
function CoverSource({ sources, title, size }: { sources: string[]; title: string; size: number }) {
  const [index, setIndex] = useState(0)
  const shape = { width: size, height: size, borderRadius: 5 }
  return sources[index] ? <Image key={sources[index]} accessibilityLabel={title + '封面'} source={{ uri: sources[index] }} resizeMode="cover" style={shape} onError={() => setIndex((n) => n + 1)} />
    : <View style={[shape, { backgroundColor: '#203F53', alignItems: 'center', justifyContent: 'center' }]}><Text accessibilityLabel="默认音乐封面" style={{ color: '#DDEFF6', fontSize: size * .47 }}>♪</Text></View>
}
export function Stars({ score, small = false }: { score: number; small?: boolean }) {
  const { isDark, colors } = useAppTheme()
  const width = Math.max(0, Math.min(100, score * 10))
  return <View accessibilityLabel={score + '分（满分10）'} style={{ alignSelf: 'flex-start', position: 'relative' }}>
    <Text style={{ color: colors.border, fontSize: small ? 12 : 17, letterSpacing: 1 }}>★★★★★</Text>
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: (width + '%') as `${number}%`, overflow: 'hidden' }}>
      <Text numberOfLines={1} style={{ color: isDark ? '#E8BD79' : '#98641E', fontSize: small ? 12 : 17, letterSpacing: 1, width: small ? 81 : 110 }}>★★★★★</Text>
    </View>
  </View>
}
export function WorkLabel({ work, subtitle }: { work: RatingWork; subtitle?: string }) {
  const { colors } = useAppTheme()
  return <View style={ui.fill}>
    <Text numberOfLines={2} style={[ui.title, { color: colors.text }]}>{work.title}</Text>
    <Text numberOfLines={2} style={[ui.meta, { color: colors.textMuted }]}>{subtitle || [work.albumName || work.artist, work.releaseYear || null, work.languageLabel].filter(Boolean).join(' · ')}</Text>
  </View>
}
export function Status({ loading, error, empty, retry }: { loading: boolean; error?: string | null; empty?: string; retry: () => void }) {
  const { colors } = useAppTheme()
  if (loading) return <View style={[ui.line, { justifyContent: 'center', padding: 15 }]}><ActivityIndicator size="small" color={colors.accent} /><Text style={[ui.meta, { color: colors.textMuted }]}>读取中…</Text></View>
  if (error) return <View style={[ui.block, { borderColor: colors.border }]}><Text accessibilityRole="alert" style={[ui.body, { color: colors.danger }]}>{error}</Text><Button label="重试" onPress={retry} /></View>
  return empty ? <Text style={[ui.body, { color: colors.textMuted, textAlign: 'center', paddingVertical: 19 }]}>{empty}</Text> : null
}
export function Pager({ result, onPage, loading }: { result: RatingPage<unknown>; onPage: (p: number) => void; loading: boolean }) {
  const { colors } = useAppTheme()
  return <View style={[ui.line, { justifyContent: 'space-between' }]}>
    <Button label="上一页" disabled={loading || result.page <= 1} onPress={() => onPage(result.page - 1)} />
    <Text style={[ui.meta, { color: colors.textMuted }]}>第 {result.page} 页 · {result.total} 条</Text>
    <Button label="下一页" disabled={loading || !result.hasMore} onPress={() => onPage(result.page + 1)} />
  </View>
}
export function useRatingPage<T>(loader: (page: number) => Promise<RatingPage<T>>) {
  const [page, setPage] = useState(1)
  const [data, setData] = useState<RatingPage<T> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [fence] = useState(() => new RatingRequestFence(() => apiClient.getSessionGeneration()))
  const retry = () => setNonce((n) => n + 1)
  useFocusEffect(useCallback(() => {
    const valid = fence.begin()
    setLoading(true); setError(null); setData(null)
    void loader(page).then((result) => { if (valid()) setData(result) }).catch((e) => {
      if (valid()) setError(getUserFacingErrorMessage(e, '榜单暂时无法读取。'))
    }).finally(() => { if (valid()) setLoading(false) })
    return () => fence.invalidate()
  }, [fence, loader, page, nonce]))
  return { data, loading, error, setPage, retry }
}
/** A mutation must belong to the still-mounted screen and its unchanged active account. */
export function useRatingMutation() {
  const live = useRef(true)
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  const current = () => { const generation = apiClient.getSessionGeneration(); return () => live.current && generation === apiClient.getSessionGeneration() }
  async function run(job: (valid: () => boolean) => Promise<void>) {
    if (lock.current || !live.current) return
    const valid = current()
    lock.current = true; setBusy(true)
    try { await job(valid) } finally { lock.current = false; if (valid()) setBusy(false) }
  }
  return { busy, run, current }
}
