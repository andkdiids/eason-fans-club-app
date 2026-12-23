import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { beijingRevenueTime, creatorRevenuePath, estimatedWeekRevenue, readCreatorRevenue, revenueAmount, SETTLEMENT_PAGE_SIZE,
  shiftRevenueMonth, validRevenueDate, type CreatorRevenue } from '@/src/features/beethoven/core/revenue'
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
  const [work, setWork] = useState<{ id: string; name: string }>()
  const [page, setPage] = useState(1)
  const [productPage, setProductPage] = useState(1)
  const [settlementPage, setSettlementPage] = useState(1)
  const [date, setDate] = useState<string>()
  const [dateDraft, setDateDraft] = useState('')
  const [dateError, setDateError] = useState<string>()
  const [filtersVisible, setFiltersVisible] = useState(false)
  const [reload, setReload] = useState(0)
  const [helpVisible, setHelpVisible] = useState(false)
  const [report, setReport] = useState<CreatorRevenue | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [latestMonth, setLatestMonth] = useState<string>()
  const textColor = { color: theme.colors.text }
  const mutedColor = { color: theme.colors.textMuted }
  const accent = { color: theme.colors.accent }
  const section = { borderTopColor: theme.colors.border }

  const workId = work?.id
  useEffect(() => {
    let active = true
    void apiClient.get<unknown>(creatorRevenuePath(month, workId, page, { date, productPage, settlementPage }), { authenticated: true }).then((raw) => {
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
  }, [month, workId, page, date, productPage, settlementPage, reload])

  function resetResult() { setReport(null); setMessage(null) }
  function selectMonth(delta: -1 | 1) {
    if (!report) return
    const next = shiftRevenueMonth(report.month, delta)
    const currentMonth = latestMonth ?? report.month
    if (!next || next > currentMonth) return
    resetResult(); setWork(undefined); setPage(1); setProductPage(1); setSettlementPage(1)
    setDate(undefined); setDateDraft(''); setDateError(undefined); setMonth(next === currentMonth ? undefined : next)
  }
  function selectWork(next?: { id: string; name: string }) {
    if (next?.id === workId) return
    resetResult(); setPage(1); setWork(next); if (report && next) setMonth(report.month)
  }
  function selectDate() {
    if (!report) return
    const next = dateDraft.trim() || undefined
    if (next && !validRevenueDate(next, report.month)) { setDateError('请输入所选月份内的有效日期。'); return }
    setDateError(undefined)
    if (next === date) return
    resetResult(); setPage(1); setDate(next); if (next) setMonth(report.month)
  }
  function clearDate() {
    setDateDraft(''); setDateError(undefined)
    if (!date) return
    resetResult(); setPage(1); setDate(undefined)
  }
  function selectPage(next: number) { resetResult(); setPage(next) }
  function selectProductPage(next: number) { resetResult(); setProductPage(next) }
  function selectSettlementPage(next: number) { resetResult(); setSettlementPage(next) }

  if (message) return <View style={styles.messageBox}>
    <Text style={mutedColor}>{message}</Text>
    <Pressable accessibilityRole="button" onPress={() => { resetResult(); setReload((value) => value + 1) }}>
      <Text style={accent}>重试</Text>
    </Pressable>
  </View>
  if (!report) return <ActivityIndicator style={styles.message} color={theme.colors.accent} />

  const currentMonth = latestMonth ?? report.month
  const { summary, actual } = report
  const weekEstimate = estimatedWeekRevenue(report)
  return <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <View style={styles.row}>
      <Pressable accessibilityRole="button" hitSlop={6} onPress={() => selectMonth(-1)}><Text style={accent}>上月</Text></Pressable>
      <Text style={[styles.heading, textColor]}>{report.month}</Text>
      <Pressable accessibilityRole="button" hitSlop={6} disabled={report.month >= currentMonth} onPress={() => selectMonth(1)}>
        <Text style={report.month >= currentMonth ? mutedColor : accent}>下月</Text>
      </Pressable>
    </View>
    <View style={[styles.overview, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted }]}>
      <Text style={mutedColor}>本月已到账收益</Text>
      <Text style={[styles.total, textColor]}>{revenueAmount(actual.monthPaid)} <Text style={[styles.unit, mutedColor]}>挂号费</Text></Text>
      <View style={styles.metrics}>
        <View style={styles.metric}><Text style={mutedColor}>兑换提成 · 已到账</Text><Text style={[styles.metricValue, textColor]}>{revenueAmount(actual.monthCommissionPaid)}</Text></View>
        <View style={styles.metric}><Text style={mutedColor}>固定底薪 · 已到账</Text><Text style={[styles.metricValue, textColor]}>{revenueAmount(actual.monthSalaryPaid)}</Text></View>
      </View>
      <View style={styles.row}>
        <Text style={textColor}>月度额度 {revenueAmount(summary.effective)} / {revenueAmount(summary.cap)}</Text>
        <Text style={mutedColor}>剩余 {revenueAmount(summary.remaining)}</Text>
      </View>
      <View accessibilityRole="progressbar" accessibilityLabel="月度收益额度使用进度"
        accessibilityValue={{ min: 0, max: 100, now: summary.progress }} style={[styles.track, { backgroundColor: theme.colors.border }]}>
        <View style={[styles.fill, { backgroundColor: theme.colors.accent, width: `${summary.progress}%` as const }]} />
      </View>
      {summary.progress >= 100 ? <Text style={mutedColor}>本月额度已用完，作品仍可正常兑换。</Text> : null}
      <Text style={mutedColor}>累计到账 {revenueAmount(summary.lifetimePaid)} · 累计待结算 {revenueAmount(summary.totalPending)}</Text>
    </View>
    <View style={styles.block}>
      <Text style={[styles.heading, textColor]}>本周收益</Text>
      <View style={styles.metrics}>
        <View style={styles.metric}><Text style={mutedColor}>本周待发提成</Text><Text style={[styles.metricValue, textColor]}>{revenueAmount(summary.thisWeekPending)}</Text></View>
        <View style={styles.metric}><Text style={mutedColor}>固定底薪</Text><Text style={[styles.metricValue, textColor]}>{actual.weeklySalaryActive ? actual.weeklySalaryTierPoints : '暂无待发'}</Text></View>
        <View style={styles.metric}><Text style={mutedColor}>本周预计 · 封顶前</Text><Text style={[styles.metricValue, textColor]}>{weekEstimate ?? '暂不可用'}</Text></View>
      </View>
      <Text style={textColor}>有效作品 {actual.validWorks} 件 · 每周底薪档位 {actual.weeklySalaryTierPoints}</Text>
      {!actual.weeklySalaryActive ? <Text style={mutedColor}>每周底薪尚未启用</Text> : null}
      {actual.nextTier ? <Text style={mutedColor}>再通过 {actual.nextTier.additionalWorks} 件，每周底薪升至 {actual.nextTier.points} 挂号费。</Text>
        : <Text style={mutedColor}>已达到最高底薪档位。</Text>}
      {actual.nextPayoutAt ? <Text style={mutedColor}>下次底薪结算：{beijingRevenueTime(actual.nextPayoutAt)}（北京时间）</Text> : null}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: helpVisible }} onPress={() => setHelpVisible((value) => !value)}>
        <Text style={accent}>收益说明 {helpVisible ? '⌃' : '⌄'}</Text>
      </Pressable>
      {helpVisible ? <View style={styles.block}>
        <Text style={mutedColor}>提成和底薪分开计算，共用月度上限。每周底薪按有效作品数确认，待发收益不计入已到账；以实际账本为准。</Text>
        <Text style={mutedColor}>理论收益 {revenueAmount(summary.theoretical)} · 有效收益 {revenueAmount(summary.effective)} · 超额未计入 {revenueAmount(summary.excluded)}</Text>
        <Text style={mutedColor}>小数结余 {revenueAmount(summary.carry)}</Text>
      </View> : null}
    </View>
    <View style={[styles.section, section]}>
      <View style={styles.row}>
        <Text style={[styles.heading, textColor]}>提成明细</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: filtersVisible }} onPress={() => setFiltersVisible((value) => !value)}>
          <Text style={accent}>筛选记录 {filtersVisible ? '⌃' : '⌄'}</Text>
        </Pressable>
      </View>
      {work || date ? <View style={styles.row}><Text style={mutedColor}>{[work?.name, date].filter(Boolean).join(' · ')}</Text>
        {work ? <Pressable accessibilityRole="button" onPress={() => selectWork()}><Text style={accent}>取消作品筛选</Text></Pressable> : null}</View> : null}
      {filtersVisible ? <View style={styles.block}>
        <Text style={mutedColor}>指定日期（所选月份内）</Text>
        <View style={styles.row}>
          <TextInput accessibilityLabel="指定日期" value={dateDraft} onChangeText={setDateDraft} placeholder="YYYY-MM-DD"
            placeholderTextColor={theme.colors.textMuted} autoCapitalize="none" autoCorrect={false} maxLength={10}
            style={[styles.dateInput, textColor, { borderColor: theme.colors.border }]} />
          <Pressable accessibilityRole="button" onPress={selectDate}><Text style={accent}>筛选</Text></Pressable>
          {date ? <Pressable accessibilityRole="button" onPress={clearDate}><Text style={accent}>清除日期</Text></Pressable> : null}
        </View>
        {dateError ? <Text style={{ color: theme.colors.danger }}>{dateError}</Text> : null}
      </View> : null}
      {report.entries.length ? report.entries.map((entry) => <View key={entry.id} style={[styles.line, section]}>
        <View style={styles.entry}><Text style={textColor}>{entry.name}</Text><Text style={mutedColor}>{beijingRevenueTime(entry.earnedAt)}</Text></View>
        <View style={styles.value}><Text style={textColor}>{revenueAmount(entry.effective)}</Text><Text style={mutedColor}>{entry.status === 'SETTLED' ? '已结算' : '待结算'}</Text></View>
      </View>) : <Text style={mutedColor}>暂无提成明细</Text>}
      <Pager page={report.page} total={report.count} pageSize={report.pageSize} label="明细" onChange={selectPage} />
    </View>
    <View style={[styles.section, section]}>
      <View style={styles.row}><Text style={[styles.heading, textColor]}>作品收益</Text><Text style={mutedColor}>{report.productCount} 件</Text></View>
      {report.products.length ? report.products.map((product) => <Pressable key={product.id} accessibilityRole="button" accessibilityState={{ selected: product.id === workId }}
        onPress={() => { selectWork(product); setFiltersVisible(true) }} style={[styles.line, section]}>
        <View style={styles.entry}><Text style={product.id === workId ? accent : textColor}>{product.name} ›</Text><Text style={mutedColor}>本月兑换 {product.monthExchanges} 次 · 累计提成 {revenueAmount(product.lifetimeCommission)}</Text></View>
        <View style={styles.value}><Text style={textColor}>{revenueAmount(product.monthCommission)}</Text><Text style={mutedColor}>本月提成</Text></View>
      </Pressable>) : <Text style={mutedColor}>暂无作品收益</Text>}
      <Pager page={report.productPage} total={report.productCount} pageSize={report.productPageSize} label="作品" onChange={selectProductPage} />
    </View>
    <View style={[styles.section, section]}>
      <Text style={[styles.heading, textColor]}>历史结算</Text>
      <Text style={mutedColor}>累计到账 {revenueAmount(summary.lifetimePaid)} · 小数结余 {revenueAmount(summary.carry)}</Text>
      <Text style={[styles.subheading, textColor]}>兑换提成</Text>
      {report.settlements.length ? report.settlements.map((settlement) => <View key={settlement.id} style={[styles.line, section]}>
        <View style={styles.entry}>
          <Text style={textColor}>{beijingRevenueTime(settlement.weekStart).slice(0, 10)} 起一周</Text>
          <Text style={mutedColor}>{settlement.sales} 次兑换 · 有效收益 {revenueAmount(settlement.effective)} · 结余 {revenueAmount(settlement.carryAfter)}</Text>
        </View>
        <View style={styles.value}>
          <Text style={textColor}>{settlement.status === 'COMPLETED' ? settlement.paid : '—'}</Text>
          <Text style={mutedColor}>{settlement.status === 'COMPLETED' ? (settlement.paid > 0 ? '已到账' : '已结算') : settlement.status === 'FAILED' ? '等待重试' : '待结算'}</Text>
        </View>
      </View>) : <Text style={mutedColor}>暂无提成结算记录</Text>}
      <Pager page={report.settlementPage} total={report.settlementCount} pageSize={SETTLEMENT_PAGE_SIZE} label="结算" onChange={selectSettlementPage} />
      <Text style={[styles.subheading, textColor]}>固定底薪</Text>
      {actual.salaryRows.length ? actual.salaryRows.map((salary) => <View key={salary.id} style={[styles.line, section]}>
        <View style={styles.entry}>
          <Text style={textColor}>{beijingRevenueTime(salary.weekStart).slice(0, 10)} 起一周</Text>
          <Text style={mutedColor}>{salary.eligibleProjectCount} 件有效作品 · 应发 {salary.theoreticalPoints}{salary.excludedPoints > 0 ? ` · 封顶未发 ${salary.excludedPoints}` : ''}</Text>
        </View>
        <View style={styles.value}><Text style={textColor}>{salary.credited ? salary.paidPoints : '—'}</Text><Text style={mutedColor}>{salary.credited ? '已到账' : '未发放'}</Text></View>
      </View>) : <Text style={mutedColor}>暂无底薪结算记录</Text>}
    </View>
  </ScrollView>
}

function Pager({ page, total, pageSize, label, onChange }: { page: number; total: number; pageSize: number; label: string; onChange: (next: number) => void }) {
  const { colors } = useAppTheme()
  if (page <= 1 && page * pageSize >= total) return null
  const last = page * pageSize >= total
  return <View style={styles.row}>
    <Pressable accessibilityRole="button" disabled={page <= 1} onPress={() => onChange(page - 1)}><Text style={{ color: page <= 1 ? colors.textMuted : colors.accent }}>上一页{label}</Text></Pressable>
    <Text style={{ color: colors.textMuted }}>{page} / {Math.max(1, Math.ceil(total / pageSize))}</Text>
    <Pressable accessibilityRole="button" disabled={last} onPress={() => onChange(page + 1)}><Text style={{ color: last ? colors.textMuted : colors.accent }}>下一页{label}</Text></Pressable>
  </View>
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth },
  headerSpacer: { width: 18 },
  heading: { fontSize: 17, fontWeight: '700' },
  subheading: { fontSize: 15, fontWeight: '700' },
  total: { fontSize: 27, fontWeight: '700', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 13, fontWeight: '400' },
  content: { paddingHorizontal: 16, paddingVertical: 13, paddingBottom: 34, gap: 16 },
  overview: { padding: 14, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, gap: 9 },
  block: { gap: 9 },
  section: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  metrics: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, gap: 5 },
  metricValue: { fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  dateInput: { flex: 1, minWidth: 120, paddingVertical: 7, paddingHorizontal: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 5 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  entry: { flex: 1, gap: 3 },
  value: { alignItems: 'flex-end', gap: 3 },
  message: { padding: 24 },
  messageBox: { padding: 24, gap: 16 },
})
