import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { checkinApi } from '@/src/api/checkin'
import { homeApi } from '@/src/api/home'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { canLoadAuthenticatedData } from '@/src/auth/lifecycle'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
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
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}>{body}</Pressable> : body
}

export default function HomeScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, authReady } = useAuth()
  const [snapshot, setSnapshot] = useState<HomeReadOnlySnapshot | null>(null)
  const [checkin, setCheckin] = useState<CheckinStatus | null>(null)
  const [prescription, setPrescription] = useState<PrescriptionStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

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
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
    >
      <View style={styles.header}>
        <View><Text style={[styles.kicker, { color: theme.colors.accent }]}>EASON FANS CLUB</Text><Text style={[styles.title, { color: theme.colors.text }]}>私家E院</Text><Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>听见 Eason，也听见自己</Text></View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/profile')} testID="home-profile-link"><Text style={[styles.profileLink, { color: theme.colors.accent }]}>我的</Text></Pressable>
      </View>

      <View style={[styles.brandBanner, { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.border }]} testID="home-brand-banner">
        <Text style={[styles.bannerTitle, { color: theme.colors.text }]}>欢迎回到私家E院</Text>
        <Text style={[styles.bannerBody, { color: theme.colors.textMuted }]}>在歌声、日常与院友动态之间，找到今天的片刻。</Text>
      </View>

      <View style={styles.sectionHeading}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>E院数据</Text><Text style={[styles.sectionHint, { color: theme.colors.textMuted }]}>服务端实时读取</Text></View>
      <View style={styles.statsGrid}>
        <StatCell label="E院人数" value={formatNumber(snapshot?.memberCount ?? null)} testID="home-stat-members" />
        <StatCell label="今日挂号" value={formatNumber(checkinCount)} detail={checkinDetail} onPress={() => router.push('/checkin')} testID="home-stat-checkin" />
        <StatCell label="今日生日" value={formatNumber(snapshot?.todayBirthdays ?? null)} testID="home-stat-birthdays" />
        <StatCell label="每日处方" value={prescriptionValue} detail={prescriptionDetail} onPress={() => router.push('/prescription-history')} testID="home-stat-prescription" />
      </View>

      <View style={[styles.module, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="home-recent-update">
        <Text style={[styles.moduleTitle, { color: theme.colors.text }]}>私家E院近期更新</Text>
        <Text style={[styles.moduleBody, { color: theme.colors.textMuted }]}>移动端近期更新内容暂未开放稳定读取接口。</Text>
        <Text style={[styles.deferred, { color: theme.colors.textMuted }]}>DEFERRED</Text>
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
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingTop: 10, paddingBottom: 18 },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.15 },
  title: { fontSize: 29, fontWeight: '800', marginTop: 4 },
  subtitle: { fontSize: 13, marginTop: 4 },
  profileLink: { fontSize: 13, fontWeight: '700', paddingTop: 6 },
  brandBanner: { borderWidth: 1, padding: 15 },
  bannerTitle: { fontSize: 17, fontWeight: '800' },
  bannerBody: { fontSize: 13, lineHeight: 19, marginTop: 5 },
  sectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 22, marginBottom: 9 },
  sectionTitle: { fontSize: 17, fontWeight: '800' },
  sectionHint: { fontSize: 11 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCell: { width: '48.5%', minHeight: 94, borderWidth: 1, padding: 12 },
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
