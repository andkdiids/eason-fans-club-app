import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, SectionList, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useRouter } from 'expo-router'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { todayApi } from '@/src/api/today'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { TodayContributionModal } from '@/src/features/today/TodayContributionModal'
import { archiveCurrentYear, archiveDaysInMonth, archiveShiftDay, beijingArchiveToday, groupTodayArchive, nativeTodayTarget, sameArchiveDay, TODAY_TYPE_LABELS, type TodayArchive, type TodayArchiveEvent, type TodayMonthDay, type TodayReceipt } from '@/src/features/today/model'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useNativePopupBlocker } from '@/src/lib/native-popup-priority'
import { useAppTheme } from '@/src/theme'

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
function dayLabel(date: TodayMonthDay) { return `${date.month}月${date.day}日` }
function formatEventDate(date: string) { return `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日` }

const ArchiveCard = memo(function ArchiveCard({ item, onViewImage, onOpenRelated, year }: { item: TodayArchiveEvent; onViewImage: (item: TodayArchiveEvent) => void; onOpenRelated: (item: TodayArchiveEvent) => void; year: number }) {
  const theme = useAppTheme()
  const [expanded, setExpanded] = useState(false)
  const [failed, setFailed] = useState(false)
  const cover = resolveMediaUrl(item.previewImageUrl ?? item.imageUrl)
  const long = item.content.length > 200 || item.content.split('\n').length > 5
  const related = nativeTodayTarget(item)
  return <View style={[styles.record, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
    <View style={styles.recordTop}>
      <View style={styles.recordCopy}>
        <View style={styles.meta}>
          <Text style={[styles.category, { color: theme.colors.accent, backgroundColor: theme.colors.accentSoft }]}>{TODAY_TYPE_LABELS[item.type]}</Text>
          <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>{formatEventDate(item.date)}</Text>
          {year > item.year ? <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>{year - item.year} 周年</Text> : null}
        </View>
        <Text style={[styles.cardTitle, { color: theme.colors.text }]}>{item.title}</Text>
        {item.reference ? <Text numberOfLines={1} style={[styles.reference, { color: theme.colors.textMuted }]}>来源：{item.reference}</Text> : null}
      </View>
      {cover ? <Pressable accessibilityRole="button" accessibilityLabel={`查看${item.title}图片`} onPress={() => onViewImage(item)} style={[styles.cover, { backgroundColor: theme.colors.surfaceMuted }]}>
        {!failed ? <Image source={{ uri: cover }} resizeMode="contain" onError={() => setFailed(true)} style={styles.coverImage} /> : <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>查看图片</Text>}
      </Pressable> : null}
    </View>
    {item.content ? <Text numberOfLines={long && !expanded ? 4 : undefined} style={[styles.description, { color: theme.colors.text }]}>{item.content}</Text> : null}
    {(long || related) ? <View style={styles.cardActions}>
      {long ? <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)} style={styles.cardAction}><Text style={[styles.link, { color: theme.colors.accent }]}>{expanded ? '收起正文' : '展开全文'}</Text></Pressable> : null}
      {related ? <Pressable accessibilityRole="button" onPress={() => onOpenRelated(item)} style={styles.cardAction}><Text style={[styles.link, { color: theme.colors.accent }]}>{related.kind === 'album' ? '查看专辑 ↗' : '查看演出资料 ↗'}</Text></Pressable> : null}
    </View> : null}
  </View>
})

function DateChooser({ value, onClose, onChoose }: { value: TodayMonthDay; onClose: () => void; onChoose: (date: TodayMonthDay) => void }) {
  const theme = useAppTheme()
  const [month, setMonth] = useState(value.month)
  const [day, setDay] = useState(value.day)
  const chooseMonth = (next: number) => { setMonth(next); setDay(previous => Math.min(previous, archiveDaysInMonth(next))) }
  return <Modal visible animationType="fade" transparent onRequestClose={onClose}>
    <View style={[styles.backdrop, { backgroundColor: theme.colors.modalScrim }]}>
      <Pressable accessibilityLabel="关闭日期选择" style={StyleSheet.absoluteFill} onPress={onClose} />
      <ScrollView style={[styles.dateDialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} contentContainerStyle={styles.dateDialogContent} keyboardShouldPersistTaps="handled">
        <View style={styles.dialogHeader}><Text style={[styles.cardTitle, { color: theme.colors.text }]}>选择历史日期</Text><Pressable accessibilityRole="button" onPress={onClose} style={styles.cardAction}><Text style={[styles.link, { color: theme.colors.accent }]}>取消</Text></Pressable></View>
        <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>月份</Text>
        <View style={styles.monthGrid}>{Array.from({ length: 12 }, (_, index) => index + 1).map(value => <Pressable accessibilityRole="button" accessibilityState={{ selected: month === value }} key={value} onPress={() => chooseMonth(value)} style={[styles.monthCell, { backgroundColor: month === value ? theme.colors.accentSoft : theme.colors.surfaceMuted }]}><Text style={[styles.dateOption, { color: month === value ? theme.colors.accent : theme.colors.text }]}>{value}月</Text></Pressable>)}</View>
        <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>日期</Text>
        <View style={styles.dayGrid}>{Array.from({ length: archiveDaysInMonth(month) }, (_, index) => index + 1).map(value => <Pressable accessibilityRole="button" accessibilityState={{ selected: day === value }} key={value} onPress={() => setDay(value)} style={[styles.dayCell, { backgroundColor: day === value ? theme.colors.accentSoft : theme.colors.surfaceMuted }]}><Text style={[styles.dateOption, { color: day === value ? theme.colors.accent : theme.colors.text }]}>{value}</Text></Pressable>)}</View>
        <Pressable accessibilityRole="button" onPress={() => onChoose({ month, day })} style={[styles.primary, { backgroundColor: theme.colors.accent }]}><Text style={[styles.primaryLabel, { color: theme.colors.background }]}>查看 {month}月{day}日</Text></Pressable>
      </ScrollView>
    </View>
  </Modal>
}

function ArchiveImageModal({ item, onClose }: { item: TodayArchiveEvent; onClose: () => void }) {
  const { height } = useWindowDimensions()
  const [failed, setFailed] = useState(false)
  const uri = resolveMediaUrl(item.originalImageUrl ?? item.imageUrl ?? item.previewImageUrl)
  return <Modal visible presentationStyle="fullScreen" animationType="fade" onRequestClose={onClose}>
    <Screen style={styles.imageScreen}>
      <View style={styles.imageHeader}><Text numberOfLines={1} style={styles.imageTitle}>{item.title}</Text><Pressable accessibilityRole="button" onPress={onClose} style={styles.cardAction}><Text style={styles.imageClose}>关闭</Text></Pressable></View>
      {uri && !failed ? <Image source={{ uri }} resizeMode="contain" style={{ flex: 1, width: '100%', minHeight: height * .45 }} onError={() => setFailed(true)} /> : <View style={styles.imageEmpty}><Text style={styles.imageTitle}>图片暂时无法读取</Text></View>}
    </Screen>
  </Modal>
}

export default function TodayArchiveScreen() {
  const theme = useAppTheme(), router = useRouter()
  const { status: authStatus } = useAuth()
  const [ownerGeneration] = useState(() => apiClient.getSessionGeneration())
  const [date, setDate] = useState<TodayMonthDay>(beijingArchiveToday)
  const [archive, setArchive] = useState<TodayArchive | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<TodayReceipt | null>(null)
  const [chooserOpen, setChooserOpen] = useState(false)
  const [contributionOpen, setContributionOpen] = useState(false)
  const [viewer, setViewer] = useState<TodayArchiveEvent | null>(null)
  const epoch = useRef(0), mounted = useRef(false), requested = useRef(date)
  useNativePopupBlocker(chooserOpen || contributionOpen || Boolean(viewer))
  const isCurrent = useCallback(() => mounted.current && apiClient.getSessionGeneration() === ownerGeneration, [ownerGeneration])
  const load = useCallback(async (next: TodayMonthDay, refresh = false) => {
    if (!isCurrent()) return
    const id = ++epoch.current
    if (!sameArchiveDay(requested.current, next)) { setArchive(null); setReceipt(null) }
    requested.current = next
    setDate(next)
    setLoading(true); setRefreshing(refresh); setError(null)
    try {
      const result = await todayApi.archive(next)
      if (id === epoch.current && isCurrent()) setArchive(result)
    } catch (reason) {
      if (id === epoch.current && isCurrent()) setError(getUserFacingErrorMessage(reason, '历史档案暂时无法加载'))
    } finally { if (id === epoch.current && isCurrent()) { setLoading(false); setRefreshing(false) } }
  }, [isCurrent])
  useEffect(() => { mounted.current = true; if (authStatus === 'authenticated') void load(requested.current); return () => { mounted.current = false; epoch.current += 1 } }, [authStatus, load])
  const selectDate = useCallback((next: TodayMonthDay) => { setChooserOpen(false); if (!sameArchiveDay(requested.current, next)) void load(next) }, [load])
  const sections = useMemo(() => groupTodayArchive(archive?.events ?? []), [archive])
  const currentYear = archiveCurrentYear()
  const openRelated = useCallback((item: TodayArchiveEvent) => { const target = nativeTodayTarget(item); if (target?.kind === 'album') router.push({ pathname: '/easmusic/album/[albumId]', params: { albumId: target.id } }); if (target?.kind === 'concert') router.push({ pathname: '/easmusic/concert/[concertId]', params: { concertId: target.id } }) }, [router])
  const onSubmitted = useCallback((result: TodayReceipt) => { if (!isCurrent()) return; setContributionOpen(false); setReceipt(result); if (result.event.status === 'APPROVED') void load(requested.current, true) }, [isCurrent, load])
  if (authStatus !== 'authenticated') return <Screen><ActivityIndicator style={styles.spinner} color={theme.colors.accent} /></Screen>
  return <Screen>
    <View style={[styles.topBar, { borderBottomColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.topAction}><Text style={[styles.link, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
      <Text style={[styles.title, { color: theme.colors.text }]}>今日</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !archive?.canSubmit }} disabled={!archive?.canSubmit} onPress={() => setContributionOpen(true)} style={[styles.topAction, styles.topRight]}><Text style={[styles.link, { color: archive?.canSubmit ? theme.colors.accent : theme.colors.textMuted }]}>＋ 投稿</Text></Pressable>
    </View>
    <View style={[styles.dateStrip, { borderBottomColor: theme.colors.border }]}>
      <Pressable accessibilityLabel="前一天" accessibilityRole="button" onPress={() => selectDate(archiveShiftDay(requested.current, -1))} style={[styles.dayArrow, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={[styles.arrow, { color: theme.colors.text }]}>‹</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`选择日期，当前${dayLabel(date)}`} onPress={() => setChooserOpen(true)} style={styles.dateButton}><Text style={[styles.dateButtonText, { color: theme.colors.text }]}>{dayLabel(date)} ▾</Text></Pressable>
      <Pressable accessibilityLabel="后一天" accessibilityRole="button" onPress={() => selectDate(archiveShiftDay(requested.current, 1))} style={[styles.dayArrow, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={[styles.arrow, { color: theme.colors.text }]}>›</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => selectDate(beijingArchiveToday())} style={styles.todayAction}><Text style={[styles.link, { color: theme.colors.accent }]}>回到今天</Text></Pressable>
    </View>
    <SectionList
      sections={sections} keyExtractor={row => row.id} stickySectionHeadersEnabled initialNumToRender={6} maxToRenderPerBatch={6} windowSize={7} refreshing={refreshing} onRefresh={() => void load(requested.current, true)}
      contentContainerStyle={styles.list}
      renderSectionHeader={({ section }) => <View style={[styles.yearHeading, { backgroundColor: theme.colors.background }]}><Text style={[styles.year, { color: theme.colors.text }]}>{section.year}<Text style={[styles.yearUnit, { color: theme.colors.textMuted }]}> 年</Text></Text><View style={[styles.yearLine, { backgroundColor: theme.colors.border }]} /></View>}
      renderItem={({ item }) => <ArchiveCard item={item} onViewImage={setViewer} onOpenRelated={openRelated} year={currentYear} />}
      ListHeaderComponent={<View>
        <View style={[styles.masthead, { backgroundColor: theme.colors.surfaceMuted }]}>
          <View style={[styles.dateBadge, { borderRightColor: theme.colors.border }]}><Text style={[styles.month, { color: theme.colors.accent }]}>{MONTHS[date.month - 1]}</Text><Text style={[styles.day, { color: theme.colors.text }]}>{String(date.day).padStart(2, '0')}</Text></View>
          <View style={styles.mastheadCopy}><Text style={[styles.kicker, { color: theme.colors.textMuted }]}>EASON · 音乐档案</Text><Text style={[styles.heading, { color: theme.colors.text }]}>历史上的{sameArchiveDay(date, beijingArchiveToday()) ? '今天' : dayLabel(date)}</Text><Text style={[styles.metaText, { color: theme.colors.textMuted }]}>在时间里，重遇熟悉的旋律。</Text></View>
        </View>
        {receipt ? <Text accessibilityRole="alert" style={[styles.notice, { color: theme.colors.success, backgroundColor: theme.colors.surfaceMuted }]}>{receipt.message}</Text> : null}
        <View style={styles.recordsHeader}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>这一天的记录</Text><Text style={[styles.metaText, { color: theme.colors.textMuted }]}>{archive ? `${archive.events.length} 条档案` : ''}</Text></View>
        {error ? <ErrorView message={error} onRetry={() => void load(requested.current)} /> : null}
      </View>}
      ListEmptyComponent={loading ? <ActivityIndicator style={styles.spinner} color={theme.colors.accent} /> : !error && archive ? <View style={[styles.empty, { borderColor: theme.colors.border }]}><Text style={[styles.cardTitle, { color: theme.colors.text }]}>这一天的故事，还等待被记下。</Text><Text style={[styles.metaText, { color: theme.colors.textMuted }]}>暂无已收录档案</Text>{archive.canSubmit ? <Pressable accessibilityRole="button" onPress={() => setContributionOpen(true)} style={styles.cardAction}><Text style={[styles.link, { color: theme.colors.accent }]}>提交今日内容</Text></Pressable> : null}</View> : null}
    />
    {chooserOpen ? <DateChooser value={date} onChoose={selectDate} onClose={() => setChooserOpen(false)} /> : null}
    {contributionOpen && archive?.canSubmit ? <TodayContributionModal date={date} onClose={() => setContributionOpen(false)} onSubmitted={onSubmitted} /> : null}
    {viewer ? <ArchiveImageModal key={viewer.id} item={viewer} onClose={() => setViewer(null)} /> : null}
  </Screen>
}
const styles = StyleSheet.create({
  topBar: { minHeight: 48, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth }, topAction: { minWidth: 65, minHeight: 44, justifyContent: 'center' }, topRight: { alignItems: 'flex-end' }, title: { fontSize: 18, fontWeight: '800' }, link: { fontSize: 13, fontWeight: '700' },
  dateStrip: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 14, gap: 7, borderBottomWidth: StyleSheet.hairlineWidth }, dayArrow: { width: 38, height: 38, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }, arrow: { fontSize: 26, lineHeight: 29 }, dateButton: { minHeight: 42, flex: 1, alignItems: 'center', justifyContent: 'center' }, dateButtonText: { fontSize: 15, fontWeight: '700' }, todayAction: { minHeight: 42, paddingLeft: 5, justifyContent: 'center' },
  list: { paddingHorizontal: 14, paddingBottom: 26 }, masthead: { marginTop: 10, borderRadius: 8, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 13 }, dateBadge: { width: 63, borderRightWidth: StyleSheet.hairlineWidth, alignItems: 'center', paddingRight: 12 }, month: { fontSize: 11, letterSpacing: 1, fontWeight: '800' }, day: { fontSize: 37, lineHeight: 41, fontWeight: '800', fontVariant: ['tabular-nums'] }, mastheadCopy: { flex: 1, gap: 3 }, kicker: { fontSize: 10, letterSpacing: 0.6, fontWeight: '700' }, heading: { fontSize: 19, fontWeight: '800' }, metaText: { fontSize: 11, lineHeight: 16 }, notice: { marginTop: 8, padding: 9, borderRadius: 5, fontSize: 12 }, recordsHeader: { minHeight: 40, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, sectionTitle: { fontSize: 15, fontWeight: '800' },
  yearHeading: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 9 }, year: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] }, yearUnit: { fontSize: 11, fontWeight: '500' }, yearLine: { height: StyleSheet.hairlineWidth, flex: 1 }, record: { marginBottom: 8, borderRadius: 7, borderWidth: StyleSheet.hairlineWidth, padding: 11 }, recordTop: { flexDirection: 'row', gap: 9, alignItems: 'flex-start' }, recordCopy: { flex: 1, gap: 4 }, meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }, category: { fontSize: 10, fontWeight: '700', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 3 }, cardTitle: { fontSize: 15, lineHeight: 21, fontWeight: '800' }, reference: { fontSize: 11, lineHeight: 16 }, cover: { width: 76, height: 76, borderRadius: 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, coverImage: { width: '100%', height: '100%' }, description: { fontSize: 13, lineHeight: 19, marginTop: 7 }, cardActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 }, cardAction: { minHeight: 40, justifyContent: 'center' }, empty: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingVertical: 24, paddingHorizontal: 8, alignItems: 'center', gap: 6 }, spinner: { marginVertical: 24 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15 }, dateDialog: { width: '100%', maxWidth: 360, maxHeight: '90%', flexGrow: 0, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9 }, dateDialogContent: { padding: 12, gap: 7 }, dialogHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, monthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 }, monthCell: { width: '23.5%', minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 5 }, dayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 }, dayCell: { width: '13%', minHeight: 36, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }, dateOption: { fontSize: 13, fontWeight: '600' }, primary: { alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: 6, marginTop: 5 }, primaryLabel: { fontSize: 14, fontWeight: '800' },
  imageScreen: { backgroundColor: '#111111' }, imageHeader: { flexDirection: 'row', paddingHorizontal: 14, alignItems: 'center', justifyContent: 'space-between', gap: 10 }, imageTitle: { color: '#fff', flexShrink: 1, fontSize: 14, fontWeight: '600' }, imageClose: { color: '#fff', fontSize: 14, fontWeight: '700' }, imageEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
