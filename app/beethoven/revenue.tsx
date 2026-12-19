import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { beijingRevenueTime, creatorRevenuePath, readCreatorRevenue, shiftRevenueMonth, type CreatorRevenue } from '@/src/features/beethoven/core/revenue'
import { useAppTheme } from '@/src/theme'

export default function BeethovenRevenue() {
  const theme = useAppTheme()
  const router = useRouter()
  const { authReady, sessionGeneration, status, user } = useAuth()
  return (
    <Screen>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" hitSlop={8}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/beethoven')}>
          <Text style={[styles.heading, { color: theme.colors.text }]}>‹</Text>
        </Pressable>
        <Text style={[styles.heading, { color: theme.colors.text }]}>我的收益</Text>
        <View style={styles.headerSpacer} />
      </View>
      {authReady && status === 'authenticated' && user
        ? <RevenueBody key={user.id + ':' + sessionGeneration} />
        : <Text style={[styles.message, { color: theme.colors.textMuted }]}>
          {status === 'unauthenticated' ? '登录后可查看自己的收益。' : status === 'network-error' ? '暂时无法确认登录状态，请稍后重试。' : '正在确认登录状态…'}
        </Text>}
    </Screen>
  )
}

function RevenueBody() {
  const theme = useAppTheme()
  const [month, setMonth] = useState<string>()
  const [workId, setWorkId] = useState<string>()
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [helpVisible, setHelpVisible] = useState(false)
  const [report, setReport] = useState<CreatorRevenue | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [latestMonth, setLatestMonth] = useState<string>()
  const textColor = { color: theme.colors.text }
  const mutedColor = { color: theme.colors.textMuted }

  useEffect(() => {
    let active = true
    void apiClient.get<unknown>(creatorRevenuePath(month, workId, page), { authenticated: true }).then((raw) => {
      if (!active) return
      const parsed = readCreatorRevenue(raw)
      if (parsed && !month) setLatestMonth(parsed.month)
      setReport(parsed)
      setMessage(parsed ? null : '移动端收益数据暂不可用，请稍后重试。')
    }).catch((error: unknown) => {
      if (!active) return
      setReport(null)
      setMessage(error instanceof ApiError && (error.status === 401 || error.status === 403 || error.status === 404)
        ? '暂时无法查看收益，请确认已登录，或稍后再试。'
        : getUserFacingErrorMessage(error, '收益暂时无法加载，请稍后再试。'))
    })
    return () => { active = false }
  }, [month, workId, page, reload])

  function resetResult() { setReport(null); setMessage(null) }
  function selectMonth(delta: -1 | 1) {
    if (!report) return
    const next = shiftRevenueMonth(report.month, delta)
    const currentMonth = latestMonth ?? report.month
    if (!next || next > currentMonth) return
    resetResult(); setWorkId(undefined); setPage(1); setMonth(next === currentMonth ? undefined : next)
  }
  function selectWork(id?: string) {
    if (id === workId) return
    resetResult(); setPage(1); setWorkId(id)
  }
  function selectPage(next: number) {
    resetResult(); setPage(next)
  }

  if (message) return <View style={styles.messageBox}>
    <Text style={mutedColor}>{message}</Text>
    <Pressable accessibilityRole="button" onPress={() => { resetResult(); setReload((value) => value + 1) }}>
      <Text style={textColor}>重试</Text>
    </Pressable>
  </View>
  if (!report) return <ActivityIndicator style={styles.message} color={theme.colors.accent} />

  const currentMonth = latestMonth ?? report.month
  const { summary, actual } = report
  const selected = report.products.find((work) => work.id === workId)
  return <ScrollView contentContainerStyle={styles.content}>
    <View style={styles.row}>
      <Pressable accessibilityRole="button" onPress={() => selectMonth(-1)}><Text style={textColor}>上月</Text></Pressable>
      <Text style={[styles.heading, textColor]}>{report.month}</Text>
      <Pressable accessibilityRole="button" disabled={report.month >= currentMonth} onPress={() => selectMonth(1)}>
        <Text style={report.month >= currentMonth ? mutedColor : textColor}>下月</Text>
      </Pressable>
    </View>
    <Text style={mutedColor}>已到账收益</Text>
    <Text style={[styles.total, textColor]}>{actual.monthPaid} / {summary.cap} 挂号费</Text>
    <Text style={textColor}>已到账提成 {actual.monthCommissionPaid} · 已到账底薪 {actual.monthSalaryPaid}</Text>
    <Text style={mutedColor}>剩余额度 {summary.remaining} · 累计到账 {summary.lifetimePaid}</Text>
    <Text style={textColor}>本周待发提成 {summary.thisWeekPending} · 有效作品 {actual.validWorks}</Text>
    <Text style={textColor}>{actual.weeklySalaryActive ? '当前每周底薪档位 ' + actual.weeklySalaryTierPoints : '每周底薪尚未启用'}</Text>
    {actual.nextTier && actual.weeklySalaryActive ? <Text style={mutedColor}>再有 {actual.nextTier.additionalWorks} 个有效作品，下一档每周 {actual.nextTier.points} 挂号费</Text> : null}
    {actual.nextPayoutAt ? <Text style={mutedColor}>预计发放：{beijingRevenueTime(actual.nextPayoutAt)}（北京时间）</Text> : null}
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: helpVisible }} onPress={() => setHelpVisible((value) => !value)}>
      <Text style={textColor}>收益说明 {helpVisible ? '⌃' : '⌄'}</Text>
    </Pressable>
    {helpVisible ? <Text style={mutedColor}>提成和底薪分开计算，共用月度上限。待发款项不计入已到账，请以到账记录为准。</Text> : null}
    {actual.salaryRows.length ? <>
      <Text style={[styles.heading, textColor]}>底薪明细</Text>
      {actual.salaryRows.map((salary) => <View key={salary.id} style={styles.row}>
        <Text style={mutedColor}>{beijingRevenueTime(salary.weekStart).slice(0, 10)} 当周</Text>
        <Text style={textColor}>{salary.paidPoints > 0 ? '已到账 ' + salary.paidPoints : '未到账'}</Text>
      </View>)}
    </> : null}
    <Text style={[styles.heading, textColor]}>作品收益</Text>
    {report.products.length ? report.products.map((work) => <Pressable key={work.id} accessibilityRole="button" accessibilityState={{ selected: work.id === workId }} onPress={() => selectWork(work.id)}>
      <Text style={textColor}>{work.name} ›</Text>
      <Text style={mutedColor}>本月兑换 {work.monthExchanges} 次 · 本月提成 {work.monthCommission} · 累计提成 {work.lifetimeCommission}</Text>
    </Pressable>) : <Text style={mutedColor}>暂无作品收益</Text>}
    <View style={styles.row}>
      <Text style={[styles.heading, textColor]}>{selected ? selected.name + ' · 提成明细' : '提成明细'}</Text>
      {workId ? <Pressable accessibilityRole="button" onPress={() => selectWork()}><Text style={textColor}>显示全部</Text></Pressable> : null}
    </View>
    {report.entries.length ? report.entries.map((entry) => <View key={entry.id} style={styles.row}>
      <View style={styles.entry}>
        <Text style={textColor}>{entry.name}</Text>
        <Text style={mutedColor}>{beijingRevenueTime(entry.earnedAt)}</Text>
      </View>
      <Text style={textColor}>{entry.effective} · {entry.status === 'SETTLED' ? '已结算' : '待结算'}</Text>
    </View>) : <Text style={mutedColor}>暂无提成明细</Text>}
    {report.count > report.pageSize ? <View style={styles.row}>
      <Pressable accessibilityRole="button" disabled={report.page <= 1} onPress={() => selectPage(report.page - 1)}><Text style={report.page <= 1 ? mutedColor : textColor}>上一页</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={report.page * report.pageSize >= report.count} onPress={() => selectPage(report.page + 1)}><Text style={report.page * report.pageSize >= report.count ? mutedColor : textColor}>下一页</Text></Pressable>
    </View> : null}
  </ScrollView>
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth },
  headerSpacer: { width: 18 },
  heading: { fontSize: 18, fontWeight: '700' },
  total: { fontSize: 24, fontWeight: '700' },
  content: { padding: 18, paddingBottom: 34, gap: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  entry: { flexShrink: 1 },
  message: { padding: 24 },
  messageBox: { padding: 24, gap: 16 },
})
