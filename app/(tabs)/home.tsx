import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { checkinApi } from '@/src/api/checkin'
import { homeApi } from '@/src/api/home'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { canLoadAuthenticatedData } from '@/src/auth/lifecycle'
import { ErrorView } from '@/src/components/ErrorView'
import { AppHeader } from '@/src/components/AppHeader'
import { Avatar } from '@/src/components/Avatar'
import { SectionHeader } from '@/src/components/SectionHeader'
import { Screen } from '@/src/components/Screen'
import { useTabInteraction } from '@/src/components/TabInteractionContext'
import { useReduceMotion } from '@/src/lib/use-reduce-motion'
import type { CheckinStatus, PrescriptionStatus } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'
import type { HomeReadOnlySnapshot } from '@/src/lib/phase6a'

const numberFormat = new Intl.NumberFormat('zh-CN')

function formatNumber(value: number | null) {
  return value === null ? '—' : numberFormat.format(value)
}

function StatCell({ label, value, detail, onPress, testID }: { label: string; value: string; detail?: string; onPress?: () => void; testID: string }) {
  const theme = useAppTheme()
  const body = <View style={[styles.statCell, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID={testID}>
    <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>{label}</Text>
    <Text style={[styles.statValue, { color: theme.colors.text }]}>{value}</Text>
    {detail ? <Text style={[styles.statDetail, { color: theme.colors.accent }]}>{detail}</Text> : null}
  </View>
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.statPressable, { opacity: pressed ? 0.72 : 1 }]}>{body}</Pressable> : <View style={styles.statPressable}>{body}</View>
}

export default function HomeScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, authReady, user } = useAuth()
  const { register } = useTabInteraction()
  const reduceMotion = useReduceMotion()
  const scrollRef = useRef<ScrollView>(null)
  const [snapshot, setSnapshot] = useState<HomeReadOnlySnapshot | null>(null)
  const [checkin, setCheckin] = useState<CheckinStatus | null>(null)
  const [prescription, setPrescription] = useState<PrescriptionStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const scrollToTop = useCallback(() => scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion }), [reduceMotion])
  const tabHandlers = useMemo(() => ({ reselect: scrollToTop }), [scrollToTop])

  useEffect(() => register('home', tabHandlers), [register, tabHandlers])

  const load = useCallback(async (refresh = false) => {
    if (!canLoadAuthenticatedData(status, authReady)) {
      setLoading(false)
      setRefreshing(false)
      return
    }
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    const [homeResult, checkinResult, prescriptionResult] = await Promise.allSettled([
      homeApi.get(),
      checkinApi.status(),
      prescriptionApi.status(),
    ])
    if (homeResult.status === 'fulfilled') setSnapshot(homeResult.value)
    if (checkinResult.status === 'fulfilled') setCheckin(checkinResult.value)
    if (prescriptionResult.status === 'fulfilled') setPrescription(prescriptionResult.value)
    if (homeResult.status === 'rejected' && checkinResult.status === 'rejected' && prescriptionResult.status === 'rejected') {
      const firstError = [homeResult, checkinResult, prescriptionResult].find((result) => result.status === 'rejected')
      const reason = firstError && firstError.status === 'rejected' ? firstError.reason : null
      setErrorMessage(reason instanceof ApiError && reason.status === 401 ? '首页数据暂时无法读取，请稍后重试。' : reason instanceof ApiError ? reason.message : '首页数据暂时无法加载')
    }
    setLoading(false)
    setRefreshing(false)
  }, [authReady, status])

  useEffect(() => {
    if (canLoadAuthenticatedData(status, authReady)) void load()
  }, [authReady, load, status])

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后即可查看首页。" /></Screen>

  const checkinCount = checkin?.todayCount ?? snapshot?.todayCheckIns ?? null
  const checkinDetail = checkin ? (checkin.checkedToday ? '今日已挂号' : '去挂号 →') : undefined
  const prescriptionValue = prescription?.hasDrawn ? `+${formatNumber(prescription.draw?.points ?? null)}` : prescription ? '待领取' : '—'
  const prescriptionDetail = prescription?.hasDrawn ? '查看处方 →' : prescription ? '去领取 →' : undefined

  return <Screen edges={['top']}>
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
    >
      <View style={styles.header}>
        <AppHeader title="私家E院" subtitle="ECFC · 听见 Eason，也听见自己" horizontalPadding={0} actions={<Pressable accessibilityRole="button" accessibilityLabel="打开我的资料" onPress={() => router.push('/profile')} testID="home-profile-link"><View style={styles.headerAvatar}><Avatar uri={user?.avatarUrl} label={user?.nickname} size={30} /></View></Pressable>} />
      </View>

      <View style={[styles.brandBanner, { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.border, borderRadius: theme.radius.image }]} testID="home-brand-banner">
        <Text style={[styles.bannerTitle, { color: theme.colors.text }]}>欢迎回到私家E院</Text>
        <Text style={[styles.bannerBody, { color: theme.colors.textMuted }]}>在歌声、日常与院友动态之间，找到今天的片刻。</Text>
      </View>

      <View style={styles.sectionHeading}><SectionHeader title="E院数据" detail="服务端实时读取" /></View>
      <View style={styles.statsGrid} testID="home-stats-grid">
        <View style={styles.statsRow} testID="home-stats-row-1">
          <StatCell label="E院人数" value={formatNumber(snapshot?.memberCount ?? null)} testID="home-stat-members" />
          <StatCell label="今日挂号" value={formatNumber(checkinCount)} detail={checkinDetail} onPress={() => router.push('/checkin')} testID="home-stat-checkin" />
        </View>
        <View style={styles.statsRow} testID="home-stats-row-2">
          <StatCell label="今日生日" value={formatNumber(snapshot?.todayBirthdays ?? null)} testID="home-stat-birthdays" />
          <StatCell label="每日处方" value={prescriptionValue} detail={prescriptionDetail} onPress={() => router.push('/prescription-history')} testID="home-stat-prescription" />
        </View>
      </View>

      <View style={[styles.module, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="home-anywhere-door">
        <View style={styles.moduleHeader}><Text style={[styles.moduleTitle, { color: theme.colors.text }]}>随意门</Text><Text style={[styles.moduleHint, { color: theme.colors.textMuted }]}>最新公开动态</Text></View>
        {snapshot?.anywhereDoor ? <View><Text style={[styles.feedAccount, { color: theme.colors.accent }]}>@{snapshot.anywhereDoor.authorUsername || '随意门'}</Text><Text style={[styles.feedTitle, { color: theme.colors.text }]}>{snapshot.anywhereDoor.title}</Text><Text style={[styles.feedDate, { color: theme.colors.textMuted }]}>{snapshot.anywhereDoor.publishedAt || '最新'}</Text></View> : <Text style={[styles.moduleBody, { color: theme.colors.textMuted }]}>暂时没有最新更新。</Text>}
      </View>

      {loading ? <ActivityIndicator color={theme.colors.accent} style={styles.loading} /> : null}
      {errorMessage ? <View style={styles.error}><Text style={[styles.errorText, { color: theme.colors.danger }]}>{errorMessage}</Text><Pressable onPress={() => void load(true)}><Text style={[styles.retry, { color: theme.colors.accent }]}>重试</Text></Pressable></View> : null}
    </ScrollView>
  </Screen>
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 30 },
  header: { paddingTop: 4, paddingBottom: 16 },
  headerAvatar: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  brandBanner: { borderWidth: 1, padding: 15 },
  bannerTitle: { fontSize: 17, fontWeight: '800' },
  bannerBody: { fontSize: 13, lineHeight: 19, marginTop: 5 },
  sectionHeading: { marginTop: 22, marginBottom: 9 },
  statsGrid: { gap: 8 },
  statsRow: { flexDirection: 'row', gap: 8 },
  statPressable: { flex: 1, minWidth: 0 },
  statCell: { flex: 1, minWidth: 0, minHeight: 94, borderWidth: 1, padding: 12 },
  statLabel: { fontSize: 12, fontWeight: '600' },
  statValue: { fontSize: 21, fontWeight: '800', marginTop: 8 },
  statDetail: { fontSize: 11, fontWeight: '700', marginTop: 4 },
  module: { borderWidth: 1, padding: 14, marginTop: 12 },
  moduleHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  moduleTitle: { fontSize: 16, fontWeight: '800' },
  moduleHint: { fontSize: 11 },
  moduleBody: { fontSize: 13, lineHeight: 20, marginTop: 8 },
  deferred: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginTop: 10 },
  feedAccount: { fontSize: 12, fontWeight: '700', marginTop: 11 },
  feedTitle: { fontSize: 15, fontWeight: '700', lineHeight: 21, marginTop: 5 },
  feedDate: { fontSize: 11, marginTop: 7 },
  loading: { paddingVertical: 18 },
  error: { alignItems: 'center', paddingVertical: 14 },
  errorText: { fontSize: 13, textAlign: 'center' },
  retry: { fontSize: 13, fontWeight: '700', marginTop: 7 },
})
