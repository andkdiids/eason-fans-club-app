import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { angelGiftApi } from '@/src/api/angel-gift'
import type { AngelGiftDraw, AngelGiftHistoryItem, AngelGiftPageData, AngelGiftVisibleBadge } from '@/src/types/angel-gift'
import { Screen } from '@/src/components/Screen'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'

function errorText(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.status === 401) return '登录状态暂时无法确认，请返回后重新登录。'
  return error instanceof ApiError ? error.message : fallback
}

function statusLabel(status: string) {
  if (status === 'ACTIVE') return '进行中'
  if (status === 'PAUSED') return '暂时暂停'
  if (status === 'SCHEDULED') return '即将开始'
  if (status === 'ENDED') return '已结束'
  return '暂不可用'
}

function formatDate(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  return date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function resultTitle(draw: AngelGiftDraw) {
  if (draw.isNewBadge) return '新勋章已加入收藏'
  if (draw.isDuplicate) return '获得了重复勋章'
  if (draw.resultType === 'POINTS_REWARD') return '获得挂号费'
  return '抽取完成'
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  const theme = useAppTheme()
  return <Text style={[styles.sectionHeading, { color: theme.colors.text }]}>{children}</Text>
}

function BadgeRow({ badge }: { badge: AngelGiftVisibleBadge }) {
  const theme = useAppTheme()
  return (
    <View style={[styles.badgeRow, { borderBottomColor: theme.colors.border }]} accessibilityLabel={(badge.isOwned ? '已拥有 ' : '未收集 ') + badge.name + (badge.isHidden ? '，隐藏款' : '')}>
      {badge.imageUrl
        ? <Image source={{ uri: badge.imageUrl }} style={styles.badgeImage} accessibilityLabel={badge.name} />
        : <View style={[styles.badgeImage, styles.badgePlaceholder, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={{ color: theme.colors.textMuted }}>勋</Text></View>}
      <View style={styles.badgeCopy}>
        <Text style={[styles.badgeName, { color: theme.colors.text }]} numberOfLines={1}>{badge.name}</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{badge.isOwned ? '已拥有' : '尚未收集'}{badge.isHidden ? ' · 隐藏款已揭晓' : ''}{badge.isReward ? ' · 系列奖励' : ''}</Text>
      </View>
      <Text style={[styles.badgeRarity, { color: theme.colors.textMuted }]}>{badge.rarity}</Text>
    </View>
  )
}

function HistoryRow({ item }: { item: AngelGiftHistoryItem }) {
  const theme = useAppTheme()
  const date = formatDate(item.createdAt)
  return (
    <View style={[styles.historyRow, { borderBottomColor: theme.colors.border }]}>
      <View style={styles.historyCopy}>
        <Text style={[styles.historyTitle, { color: theme.colors.text }]} numberOfLines={1}>{item.result || (item.kind === 'DRAW' ? '完成一次抽取' : '完成余药回收')}</Text>
        {date ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{date}</Text> : null}
      </View>
      {item.rewardAmount ? <Text style={[styles.historyReward, { color: theme.colors.success }]}>+{item.rewardAmount}</Text> : null}
    </View>
  )
}

export function AngelGiftScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus } = useAuth()
  const [page, setPage] = useState<AngelGiftPageData | null>(null)
  const [drawResult, setDrawResult] = useState<AngelGiftDraw | null>(null)
  const [history, setHistory] = useState<AngelGiftHistoryItem[]>([])
  const [historyPage, setHistoryPage] = useState(1)
  const [historyHasMore, setHistoryHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const drawLock = useRef(false)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setLoadError(null)
    try {
      const next = await angelGiftApi.status()
      setPage(next)
      setHistory(next.history)
      setHistoryPage(1)
      setHistoryHasMore(next.historyHasMore)
    } catch (error) {
      setLoadError(errorText(error, '天使的礼物暂时无法加载，请稍后重试。'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    if (authStatus === 'authenticated') void load()
  }, [authStatus, load])

  const campaign = page?.campaign || null
  const canDraw = Boolean(
    campaign
    && page?.user
    && campaign.status === 'ACTIVE'
    && campaign.prizePoolValid
    && (campaign.dailyDrawLimit === null || page.user.todayCount < campaign.dailyDrawLimit)
    && (campaign.totalDrawLimit === null || page.user.totalCount < campaign.totalDrawLimit),
  )
  const revealedHiddenResult = useMemo(() => Boolean(
    drawResult?.badge
    && page?.campaign?.collection.visibleBadges.some((badge) => badge.id === drawResult.badge?.id && badge.isHidden),
  ), [drawResult, page])

  const submitDraw = useCallback(async () => {
    if (drawLock.current || !canDraw || !campaign) return
    drawLock.current = true
    setDrawing(true)
    setActionError(null)
    setDrawResult(null)
    try {
      const result = await angelGiftApi.draw({ campaignId: campaign.id, idempotencyKey: randomUUID() })
      setDrawResult(result.draw)
      if (result.page) {
        setPage(result.page)
        setHistory(result.page.history)
        setHistoryPage(1)
        setHistoryHasMore(result.page.historyHasMore)
      } else {
        await load(true)
      }
    } catch (error) {
      setActionError(errorText(error, '本次抽取未能完成，请稍后重试。'))
    } finally {
      drawLock.current = false
      setDrawing(false)
    }
  }, [campaign, canDraw, load])

  const loadMoreHistory = useCallback(async () => {
    if (!campaign || loadingHistory || !historyHasMore) return
    setLoadingHistory(true)
    setHistoryError(null)
    const nextPage = historyPage + 1
    try {
      const result = await angelGiftApi.history(campaign.id, nextPage)
      setHistory((current) => [...current, ...result.items])
      setHistoryPage(result.page)
      setHistoryHasMore(result.hasMore)
    } catch (error) {
      setHistoryError(errorText(error, '记录暂时无法加载。'))
    } finally {
      setLoadingHistory(false)
    }
  }, [campaign, historyHasMore, historyPage, loadingHistory])

  if (loading && !page) {
    return <Screen><View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /><Text style={[styles.meta, { color: theme.colors.textMuted }]}>正在读取本期状态…</Text></View></Screen>
  }

  return (
    <Screen>
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="返回E院中心" onPress={() => router.back()} style={styles.backButton} hitSlop={8}>
            <Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text>
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>天使的礼物</Text>
            <Text style={[styles.meta, { color: theme.colors.textMuted }]}>结果与收藏由服务器记录</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="刷新天使的礼物" onPress={() => void load(true)} style={styles.refreshButton} hitSlop={8}>
            <Text style={[styles.refreshGlyph, { color: theme.colors.accent }]}>↻</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
        >
          {loadError && !page ? (
            <View style={styles.errorBlock}>
              <Text style={[styles.sectionHeading, { color: theme.colors.text }]}>暂时无法连接</Text>
              <Text style={[styles.body, { color: theme.colors.textMuted }]}>{loadError}</Text>
              <ActionButton title="重新加载" onPress={() => void load()} disabled={loading} />
            </View>
          ) : null}
          {loadError && page ? <InlineNotice message={loadError} tone="danger" /> : null}
          {page?.campaign ? (
            <>
              <View style={styles.campaignHeader}>
                <View style={styles.campaignTitleRow}>
                  <View style={styles.campaignCopy}>
                    <Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>本期主题</Text>
                    <Text style={[styles.campaignTitle, { color: theme.colors.text }]}>{page.campaign.title}</Text>
                  </View>
                  <View style={[styles.statusTag, { borderColor: theme.colors.border }]}>
                    <Text style={[styles.statusText, { color: theme.colors.textMuted }]}>{statusLabel(page.campaign.status)}</Text>
                  </View>
                </View>
                {page.campaign.subtitle ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>{page.campaign.subtitle}</Text> : null}
                {page.campaign.endsAt ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期结束：{formatDate(page.campaign.endsAt) || '以服务器时间为准'}</Text> : null}
              </View>

              <View style={[styles.statsRow, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]}>
                <Stat label="挂号费" value={page.user ? String(page.user.balance) : '—'} />
                <Stat label="今日抽取" value={page.user ? String(page.user.todayCount) : '—'} />
                <Stat label="累计抽取" value={page.user ? String(page.user.totalCount) : '—'} />
              </View>

              <View style={styles.drawSection}>
                <Text style={[styles.body, { color: theme.colors.textMuted }]}>单次消耗 {page.campaign.drawCost} 挂号费，抽取结果由服务器结算。</Text>
                <ActionButton title={drawing ? '正在抽取…' : '抽取一次'} onPress={() => void submitDraw()} disabled={!canDraw || drawing} loading={drawing} testID="angel-gift-draw" />
                {!page.campaign.prizePoolValid ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期奖品暂不可用。</Text> : null}
                {page.campaign.status !== 'ACTIVE' ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>当前主题未开放抽取。</Text> : null}
                {page.user && page.campaign.dailyDrawLimit !== null && page.user.todayCount >= page.campaign.dailyDrawLimit
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>今日抽取次数已达上限。</Text> : null}
                {page.user && page.campaign.totalDrawLimit !== null && page.user.totalCount >= page.campaign.totalDrawLimit
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期抽取次数已达上限。</Text> : null}
                {actionError ? <InlineNotice message={actionError} tone="danger" /> : null}
              </View>

              {drawResult ? (
                <View style={[styles.resultSection, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]} accessibilityLiveRegion="polite">
                  <SectionHeading>本次结果</SectionHeading>
                  <Text style={[styles.resultTitle, { color: theme.colors.text }]}>{resultTitle(drawResult)}</Text>
                  <Text style={[styles.body, { color: theme.colors.text }]}>{drawResult.prizeName}</Text>
                  {drawResult.rewardAmount ? <Text style={[styles.body, { color: theme.colors.success }]}>服务器记账 +{drawResult.rewardAmount} 挂号费</Text> : null}
                  {revealedHiddenResult ? <InlineNotice message="服务器已揭晓一枚隐藏款，收藏列表已更新。" tone="success" /> : null}
                  <Text style={[styles.meta, { color: theme.colors.textMuted }]}>余额：{drawResult.balanceAfter} 挂号费</Text>
                </View>
              ) : null}

              <View style={styles.collectionSection}>
                <SectionHeading>收藏</SectionHeading>
                <Text style={[styles.body, { color: theme.colors.textMuted }]}>已拥有 {page.campaign.collection.visibleOwnedCount} / {page.campaign.collection.visibleTotalCount}</Text>
                {page.campaign.collection.hiddenRevealedCount > 0
                  ? <Text style={[styles.meta, { color: theme.colors.accent }]}>已揭晓隐藏款 {page.campaign.collection.hiddenRevealedCount} 枚</Text> : null}
                {page.campaign.collection.collectionRewardRevealed
                  ? <Text style={[styles.meta, { color: theme.colors.accent }]}>系列奖励已揭晓</Text> : null}
                {page.campaign.collection.collectionComplete
                  ? <Text style={[styles.meta, { color: theme.colors.success }]}>本期收藏已完成</Text> : null}
                {page.campaign.collection.visibleBadges.map((badge) => <BadgeRow key={badge.id} badge={badge} />)}
                {page.campaign.collection.visibleBadges.length === 0
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>暂无可展示的收藏项目。</Text> : null}
              </View>

              <View style={styles.historySection}>
                <SectionHeading>最近记录</SectionHeading>
                {history.length ? history.map((item) => <HistoryRow key={item.id} item={item} />)
                  : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>暂无记录。</Text>}
                {historyError ? <InlineNotice message={historyError} tone="danger" /> : null}
                {historyHasMore ? <ActionButton title={loadingHistory ? '正在加载…' : '查看更多记录'} onPress={() => void loadMoreHistory()} disabled={loadingHistory} /> : null}
              </View>
            </>
          ) : null}
          {!loadError && page && !page.campaign ? (
            <View style={styles.emptyState}>
              <Text style={[styles.sectionHeading, { color: theme.colors.text }]}>暂无进行中的主题</Text>
              <Text style={[styles.body, { color: theme.colors.textMuted }]}>{page.upcomingCampaign?.title || '新主题开放后会显示在这里。'}</Text>
              {page.upcomingCampaign?.startsAt
                ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>预计开始：{formatDate(page.upcomingCampaign.startsAt) || '以服务器时间为准'}</Text> : null}
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Screen>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme()
  return <View style={styles.stat}><Text style={[styles.statValue, { color: theme.colors.text }]}>{value}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{label}</Text></View>
}

function ActionButton({ title, onPress, disabled, loading, testID }: { title: string; onPress: () => void; disabled?: boolean; loading?: boolean; testID?: string }) {
  const theme = useAppTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(loading) }}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      style={[styles.actionButton, { backgroundColor: disabled ? theme.colors.surfaceMuted : theme.colors.accent, borderColor: theme.colors.border }]}
    >
      {loading ? <ActivityIndicator size="small" color={theme.colors.text} /> : null}
      <Text style={[styles.actionText, { color: disabled ? theme.colors.textMuted : '#FFFFFF' }]}>{title}</Text>
    </Pressable>
  )
}

function InlineNotice({ message, tone }: { message: string; tone: 'danger' | 'success' }) {
  const theme = useAppTheme()
  return <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: tone === 'danger' ? theme.colors.danger : theme.colors.success }]}>{message}</Text>
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  backButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerCopy: { flex: 1, paddingLeft: 5 },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  refreshButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  refreshGlyph: { fontSize: 25 },
  content: { paddingHorizontal: 20, paddingBottom: 36 },
  campaignHeader: { paddingTop: 20, paddingBottom: 18, gap: 7 },
  campaignTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  campaignCopy: { flex: 1 },
  eyebrow: { fontSize: 12, marginBottom: 4 },
  campaignTitle: { fontSize: 23, fontWeight: '700', lineHeight: 30 },
  statusTag: { paddingHorizontal: 9, paddingVertical: 5, borderWidth: 1, borderRadius: 6, marginTop: 14 },
  statusText: { fontSize: 12, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 21 },
  meta: { fontSize: 12, lineHeight: 18 },
  statsRow: { flexDirection: 'row', paddingVertical: 13, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  stat: { flex: 1, gap: 3 },
  statValue: { fontSize: 18, fontWeight: '700' },
  drawSection: { paddingVertical: 18, gap: 12 },
  actionButton: { minHeight: 48, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  actionText: { fontSize: 15, fontWeight: '700' },
  resultSection: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 18, gap: 8 },
  sectionHeading: { fontSize: 17, fontWeight: '700', marginBottom: 5 },
  resultTitle: { fontSize: 15, fontWeight: '700' },
  notice: { fontSize: 13, lineHeight: 19, marginTop: 3 },
  collectionSection: { paddingTop: 20, paddingBottom: 18 },
  badgeRow: { minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 11 },
  badgeImage: { width: 38, height: 38, borderRadius: 19 },
  badgePlaceholder: { alignItems: 'center', justifyContent: 'center' },
  badgeCopy: { flex: 1, gap: 2 },
  badgeName: { fontSize: 14, fontWeight: '600' },
  badgeRarity: { fontSize: 11 },
  historySection: { paddingTop: 18, gap: 3 },
  historyRow: { minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10 },
  historyCopy: { flex: 1, gap: 2 },
  historyTitle: { fontSize: 13, fontWeight: '600' },
  historyReward: { fontSize: 13, fontWeight: '700' },
  errorBlock: { paddingTop: 28, gap: 10 },
  emptyState: { paddingTop: 28, gap: 10 },
})
