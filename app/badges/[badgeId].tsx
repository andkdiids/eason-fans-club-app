import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { badgesApi } from '@/src/api/badges'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { BadgeImage } from '@/src/components/BadgeImage'
import { GlobalShareButton } from '@/src/components/GlobalShareButton'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import { badgeStatusLabel, canEquipBadge, formatBadgeProgress } from '@/src/lib/badges'
import { getBadgeRarityLabel } from '@/src/lib/angel-gift-material'
import { formatServerDate } from '@/src/lib/date'
import type { Badge } from '@/src/types/badges'
import { useAppTheme } from '@/src/theme'
import { useAuth } from '@/src/auth/AuthProvider'

function DetailRow({ label, value }: { label: string; value?: string | null }) {
  const theme = useAppTheme()
  if (!value) return null
  return <View style={[styles.detailRow, { borderBottomColor: theme.colors.border }]}><Text style={[styles.detailLabel, { color: theme.colors.textMuted }]}>{label}</Text><Text style={[styles.detailValue, { color: theme.colors.text }]}>{value}</Text></View>
}

export default function BadgeDetailScreen() {
  const { user, sessionGeneration } = useAuth()
  const { badgeId } = useLocalSearchParams<{ badgeId: string }>()
  return <BadgeDetailOwner key={JSON.stringify([user?.id, sessionGeneration, badgeId])} />
}

function BadgeDetailMotionImage({ badge }: { badge: Badge }) {
  const [motionUri, setMotionUri] = useState<string | null>(null)
  useFocusEffect(useCallback(() => {
    let active = true
    const generation = apiClient.getSessionGeneration()
    setMotionUri(null)
    void badgesApi.motion(badge).then(uri => {
      if (active && generation === apiClient.getSessionGeneration()) setMotionUri(uri)
    }).catch(() => undefined)
    return () => { active = false; setMotionUri(null) }
  }, [badge]))
  return <BadgeImage badge={badge} size={112} motionUri={motionUri} />
}

function BadgeDetailOwner() {
  const theme = useAppTheme()
  const { user } = useAuth()
  const router = useRouter()
  const { badgeId } = useLocalSearchParams<{ badgeId: string }>()
  const [badge, setBadge] = useState<Badge | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [pending, setPending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const mutationLock = useRef(false)
  const loadSequence = useRef(0)

  const load = useCallback(async (refresh = false) => {
    if (!badgeId || Array.isArray(badgeId)) return
    const sequence = ++loadSequence.current
    const generation = apiClient.getSessionGeneration()
    const current = () => sequence === loadSequence.current && generation === apiClient.getSessionGeneration()
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    try {
      const response = await badgesApi.detail(badgeId)
      if (current()) setBadge(response.badge)
    } catch (error) {
      if (!current()) return
      setBadge(null)
      setErrorMessage(getUserFacingErrorMessage(error, '勋章详情暂时无法加载'))
    } finally {
      if (current()) { setLoading(false); setRefreshing(false) }
    }
  }, [badgeId])

  useFocusEffect(useCallback(() => {
    void load()
    return () => { loadSequence.current++ }
  }, [load]))

  const toggleEquip = async () => {
    if (!badge || mutationLock.current || (!badge.isEquipped && !canEquipBadge(badge))) return
    mutationLock.current = true
    setPending(true)
    setErrorMessage(null)
    try {
      if (badge.isEquipped) await badgesApi.unequip(badge.id)
      else await badgesApi.equip(badge.id)
      await load(true)
    } catch (error) {
      // Re-read after either outcome; the server remains the source of truth.
      await load(true)
      setErrorMessage(getUserFacingErrorMessage(error, '佩戴状态更新失败，请稍后重试'))
    } finally {
      mutationLock.current = false
      setPending(false)
    }
  }

  if (loading && !badge) return <LoadingView label="正在加载勋章详情…" />
  if (errorMessage && !badge) return <Screen><ErrorView message={errorMessage} onRetry={() => void load()} /></Screen>
  if (!badge) return <Screen><ErrorView title="勋章不可见" message="这枚勋章不存在、未开放，或当前账号无权查看。" onRetry={() => void load()} /></Screen>

  const progress = formatBadgeProgress(badge.progress)
  const validity = badge.validityType === 'DAYS' && badge.validityDays ? `${badge.validityDays} 天有效` : badge.validityType === 'PERMANENT' ? '永久有效' : null
  const actionAvailable = badge.isEquipped || canEquipBadge(badge)
  const series = badge.series

  return (
    <Screen edges={['top']}>
      <View style={styles.topBar}><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.topTitle, { color: theme.colors.text }]}>勋章详情</Text><View style={styles.topSpacer} /></View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.hero, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <BadgeDetailMotionImage badge={badge} />
          <Text style={[styles.name, { color: theme.colors.text }]}>{badge.name}</Text>
          {badge.status === 'OBTAINED' && badge.visibility === 'PUBLIC' && user ? <GlobalShareButton target={{ kind: 'badge', name: badge.name, rarityLabel: getBadgeRarityLabel(badge.rarity), uid: user.uid, ownerName: user.nickname, imageUrl: badge.imageUrl }} accessibilityLabel="分享公开勋章" /> : null}
          <Text style={[styles.status, { color: badge.status === 'OBTAINED' ? theme.colors.success : theme.colors.textMuted }]}>{badgeStatusLabel(badge)}</Text>
          {actionAvailable ? <Pressable accessibilityRole="button" disabled={pending} onPress={() => void toggleEquip()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: pending ? 0.55 : 1 }]}><Text style={styles.primaryText}>{pending ? '处理中…' : badge.isEquipped ? '取消佩戴' : '佩戴勋章'}</Text></Pressable> : badge.status === 'OBTAINED' && !badge.isWearable ? <Text style={[styles.unavailable, { color: theme.colors.textMuted }]}>此勋章不可佩戴</Text> : null}
        </View>
        {errorMessage ? <Text style={[styles.inlineError, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
        <View style={[styles.section, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>勋章信息</Text>
          <DetailRow label="稀有度" value={getBadgeRarityLabel(badge.rarity)} />
          <DetailRow label="可见性" value={badge.visibility === 'PUBLIC' ? '公开' : badge.visibility === 'HIDDEN' ? '隐藏' : '秘密'} />
          <DetailRow label="获取方式" value={badge.grantType === 'AUTO' ? '自动' : badge.grantType === 'MANUAL' ? '手动' : '活动'} />
          <DetailRow label="获得时间" value={badge.obtainedAt ? formatServerDate(badge.obtainedAt) : null} />
          <DetailRow label="有效期" value={badge.expiresAt ? `${validity || '有效'} · 至 ${formatServerDate(badge.expiresAt)}` : validity} />
        </View>
        {badge.description ? <View style={[styles.section, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>描述</Text><Text style={[styles.paragraph, { color: theme.colors.textMuted }]}>{badge.description}</Text></View> : null}
        {badge.acquisitionDescription ? <View style={[styles.section, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>获取条件</Text><Text style={[styles.paragraph, { color: theme.colors.textMuted }]}>{badge.acquisitionDescription}</Text></View> : null}
        {badge.progress ? <View style={[styles.section, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>勋章进度</Text>{badge.progress.progressUnsupported ? <Text style={[styles.paragraph, { color: theme.colors.textMuted }]}>当前勋章暂不提供进度。</Text> : <><View style={styles.progressHeader}><Text style={[styles.progressValue, { color: theme.colors.accent }]}>{progress || '—'}</Text><Text style={[styles.progressPercentage, { color: theme.colors.textMuted }]}>{badge.progress.percentage}%</Text></View><View style={[styles.progressTrack, { backgroundColor: theme.colors.surfaceMuted }]}><View style={[styles.progressFill, { backgroundColor: theme.colors.accent, width: `${Math.max(0, Math.min(100, badge.progress.percentage))}%` }]} /></View></>}</View> : null}
        {series ? <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/badge-series/[seriesId]', params: { seriesId: series.id } })} style={[styles.section, styles.seriesLink, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><View style={styles.seriesCopy}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>所属系列</Text><Text style={[styles.paragraph, { color: theme.colors.textMuted }]}>{series.name}{series.description ? ` · ${series.description}` : ''}</Text></View><Text style={{ color: theme.colors.accent, fontSize: 24 }}>›</Text></Pressable> : null}
      </ScrollView>
      {refreshing ? <ActivityIndicator color={theme.colors.accent} style={styles.refreshIndicator} /> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  topBar: { minHeight: 50, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  topSpacer: { width: 48 },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  hero: { alignItems: 'center', padding: 22, borderWidth: 1, borderRadius: 4 },
  name: { marginTop: 12, fontSize: 23, fontWeight: '800', textAlign: 'center' },
  status: { marginTop: 5, fontSize: 13 },
  primaryButton: { marginTop: 16, minWidth: 132, alignItems: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 3 },
  primaryText: { color: '#FFFFFF', fontWeight: '800' },
  unavailable: { marginTop: 16, fontSize: 13 },
  inlineError: { fontSize: 13 },
  section: { padding: 16, borderWidth: 1, borderRadius: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  detailRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: 1 },
  detailLabel: { width: 72, fontSize: 13 },
  detailValue: { flex: 1, fontSize: 13, textAlign: 'right' },
  paragraph: { marginTop: 8, fontSize: 14, lineHeight: 22 },
  progressHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 12 },
  progressValue: { fontSize: 22, fontWeight: '800' },
  progressPercentage: { fontSize: 13 },
  progressTrack: { height: 8, overflow: 'hidden', marginTop: 9, borderRadius: 4 },
  progressFill: { height: '100%', borderRadius: 4 },
  seriesLink: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seriesCopy: { flex: 1 },
  refreshIndicator: { position: 'absolute', right: 16, top: 16 },
})
