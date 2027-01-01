import { DiscAwards, DiscRoom, DeckHost, DiscCabinet } from '@/src/components/angel-gift/DiscRoom'
import { WebStageHost, type WebStageHostHandle } from '@/src/components/angel-gift/WebStageHost'
import { rackDragOffset } from '@/src/lib/angel-stage-layout'
import { randomUUID } from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Image, AppState, ActivityIndicator, BackHandler, FlatList, Modal, Platform, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ViewToken } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { angelGiftApi } from '@/src/api/angel-gift'
import { ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { angelGiftErrorPresentation } from '@/src/lib/angel-gift-error'
import { canAffordAngelGiftDraw, canSwitchAngelGiftCampaign, isAngelGiftCampaignBound, isConfirmedVoidedAngelGiftDraw, isDefinitiveAngelGiftDrawRejection, visibleAngelGiftCampaigns, type PendingAngelGiftDraw } from '@/src/lib/angel-gift-batch'
import { clearMatchingPendingAngelGiftDraw, clearPendingAngelGiftDraw, readPendingAngelGiftDraw, savePendingAngelGiftDraw } from '@/src/lib/angel-gift-pending'
import { getAngelGiftDrawConfirmation, isAngelGiftDrawConfirmationSkippedToday, saveAngelGiftDrawConfirmationSkipToday, type AngelGiftDrawConfirmation } from '@/src/lib/angel-gift-draw-confirmation'
import { isAngelGiftDrawLocked, isAngelGiftRevealActive, shouldMountAngelGiftReveal, transitionAngelGiftReveal, type AngelGiftRevealEvent, type AngelGiftRevealPhase } from '@/src/lib/angel-gift-reveal'
import type { AngelGiftDraw, AngelGiftDrawCount, AngelGiftHistoryItem, AngelGiftPageData, AngelGiftVisibleBadge } from '@/src/types/angel-gift'
import { Screen } from '@/src/components/Screen'
import { ErrorView } from '@/src/components/ErrorView'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import { BadgeArtwork, BadgeGalleryCard, OwnedBadgeViewer } from '@/src/components/angel-gift/BadgeMaterial'
import { GalaxyPool } from '@/src/components/angel-gift/GalaxyPool'
import { AngelGiftReveal } from '@/src/components/angel-gift/AngelGiftReveal'
import { AngelGiftBatchReveal } from '@/src/components/angel-gift/AngelGiftBatchReveal'
import { useAngelGiftMotion } from '@/src/components/angel-gift/useAngelGiftMotion'
import { RankingEntries } from '@/src/components/angel-gift/RankingEntries'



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

function themes(page: AngelGiftPageData | null) {
  const active = page?.campaignOptions.filter(item => item.status === 'ACTIVE') || []
  const preview = page?.upcomingCampaign
  return preview && !active.some(item => item.id === preview.id)
    ? [...active, { ...preview, status: 'SCHEDULED', remainingDraws: 0 }]
    : active
}

export function AngelGiftScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus, user: authUser } = useAuth()
  const reducedMotion = useReducedMotion()
  const insets = useSafeAreaInsets()
  const drawPalette = theme.isDark
    ? { background: '#38342B', pressed: '#4A4438', disabled: '#302F2B', border: '#75694D', title: '#F1E8D1', cost: '#C4BAA3', primary: '#A88E54', primaryText: '#17150F' }
    : { background: '#FBF8F0', pressed: '#F1E8D5', disabled: '#F0EEE8', border: '#D9C99E', title: '#4A4438', cost: '#777164', primary: '#E8D9B2', primaryText: '#393326' }
  const [page, setPage] = useState<AngelGiftPageData | null>(null)
  const [drawResult, setDrawResult] = useState<AngelGiftDraw | null>(null)
  const stageList=useRef<FlatList<AngelGiftVisibleBadge>>(null)
  const stageHost=useRef<WebStageHostHandle>(null)
  const stageViewport=useRef<View>(null)
  const stageScrollBounds=useRef({content:0,viewport:0})
  const pendingCdPage=useRef<{data:AngelGiftPageData;userId:string;campaignId:string}|null>(null)
  const [receiptTotals,setReceiptTotals]=useState<{total:number;required:number|null}>({total:0,required:null})
  const [finishedStage,setFinishedStage]=useState<string>()
  const [batchDraws, setBatchDraws] = useState<AngelGiftDraw[] | null>(null)
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null)
  const [switching, setSwitching] = useState(false)
  const [pendingDraw, setPendingDraw] = useState<PendingAngelGiftDraw | null>(null)
  const [pendingReady, setPendingReady] = useState(false)
  const [pendingError, setPendingError] = useState<string | null>(null)
  const [history, setHistory] = useState<AngelGiftHistoryItem[]>([])
  const [historyPage, setHistoryPage] = useState(1)
  const [historyHasMore, setHistoryHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [drawSpinStartedAt, setDrawSpinStartedAt] = useState(0)
  const [revealPhase, setRevealPhase] = useState<AngelGiftRevealPhase>('IDLE')
  const [selectedBadge, setSelectedBadge] = useState<AngelGiftVisibleBadge | null>(null)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [loadError, setLoadError] = useState<ReturnType<typeof angelGiftErrorPresentation> | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [drawConfirmation, setDrawConfirmation] = useState<AngelGiftDrawConfirmation | null>(null)
  const [skipDrawConfirmationToday, setSkipDrawConfirmationToday] = useState(false)
  const [drawConfirmationOpening, setDrawConfirmationOpening] = useState(false)
  const [drawConfirmationBusy, setDrawConfirmationBusy] = useState(false)
  const drawLock = useRef(false)
  const drawConfirmationLock = useRef(false)
  const drawConfirmationBusyLock = useRef(false)
  const selectedCampaignRef = useRef<string | null>(null)
  const switchLock = useRef(false)
  const requestSequence = useRef(0)
  const authUserRef = useRef<string | null>(null)
  const themeFade = useSharedValue(1)
  const themeTransitionStyle = useAnimatedStyle(() => ({ opacity: themeFade.value }))
  const phaseRef = useRef<AngelGiftRevealPhase>('IDLE')
  const readiness = useRef({ result: false, image: false, charge: false })
  const drawResultRef = useRef<AngelGiftDraw | null>(null)
  const skipRequested = useRef(false)
  const refreshAfterReveal = useRef(false)
  const screenMounted = useRef(true)
  const { width } = useWindowDimensions()
  const [poolInViewport, setPoolVisible] = useState(true)
  const poolVisible = poolInViewport && !page?.campaign?.cdShelf
  const poolBounds = useRef({ y: 0, height: 280 })
  const poolVisibility = useRef(true)
  const [visibleIds, setVisibleIds] = useState<ReadonlySet<string>>(new Set())
  const revealing = isAngelGiftRevealActive(revealPhase)
  const revealVisible = shouldMountAngelGiftReveal(revealPhase)
  const overlayVisible = Boolean(selectedBadge) || revealVisible || Boolean(batchDraws)
  const animationVisible = Boolean(selectedBadge) || revealing
  const cdDrawBusy=Boolean(page?.campaign?.cdShelf)&&(drawing||Boolean(batchDraws))
  const motion = useAngelGiftMotion(drawing, Boolean(reducedMotion), overlayVisible || (!poolVisible && visibleIds.size === 0) || cdDrawBusy, animationVisible)
  const viewabilityConfig = useMemo(() => ({ itemVisiblePercentThreshold: 20, minimumViewTime: 100 }), [])
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<AngelGiftVisibleBadge>[] }) => {
    const next = new Set(viewableItems.map((item) => item.item.id))
    setVisibleIds((current) => current.size === next.size && [...next].every((id) => current.has(id)) ? current : next)
  }, [])
  const [avoidDraw, setAvoidDraw] = useState(false)
  const dock = useRef({ list: 0, campaignTop: 0, stats: 0, section: 0, row: 0, height: 0, scroll: 0, occupied: false })
  const checkDock = useCallback((patch: Partial<typeof dock.current>) => {
    const bounds = Object.assign(dock.current, patch)
    const distance = bounds.list + bounds.scroll - bounds.campaignTop - bounds.section - bounds.row
    const bottom = width < 768 ? 132 : 80
    const statsDistance = bounds.list + bounds.scroll - bounds.campaignTop - bounds.stats
    const occupied = statsDistance > bottom - 6 && distance - bounds.height < bottom + 50
    if (occupied !== bounds.occupied) {
      bounds.occupied = occupied
      setAvoidDraw(occupied)
    }
  }, [width])
  const onRackDrag=useCallback((start:number,translation:number)=>{
    if(drawLock.current||switchLock.current||drawConfirmationLock.current||isAngelGiftDrawLocked(phaseRef.current))return
    const {content,viewport}=stageScrollBounds.current
    if(content<=0||viewport<=0)return
    const offset=rackDragOffset(start,translation,Math.max(0,content-viewport))
    if(offset!==null)stageList.current?.scrollToOffset({offset,animated:false})
  },[])
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offset=event.nativeEvent.contentOffset.y,height=event.nativeEvent.layoutMeasurement.height
    checkDock({ scroll: offset })
    stageHost.current?.scroll(offset)
    const bounds = poolBounds.current
    const visible = offset < bounds.y + bounds.height && offset + height > bounds.y
    if (visible !== poolVisibility.current) { poolVisibility.current = visible; setPoolVisible(visible) }
  }, [checkDock])
  const onSelectBadge = useCallback((badge: AngelGiftVisibleBadge) => setSelectedBadge(badge), [setSelectedBadge])
  const renderBadge = useCallback(({ item }: { item: AngelGiftVisibleBadge }) => <BadgeGalleryCard
    badge={item}
    width={(width - 52) / 2}
    active={motion.active && visibleIds.has(item.id)}
    quality={motion.quality}
    clock={motion.clock}
    reduced={Boolean(reducedMotion)}
    onPress={onSelectBadge}
  />, [motion.active, motion.clock, motion.quality, onSelectBadge, reducedMotion, visibleIds, width])
  useEffect(() => {
    screenMounted.current = true
    return () => {
      screenMounted.current = false
      requestSequence.current += 1
    }
  }, [])
  useEffect(() => {
    const userId = authUser?.id || null
    authUserRef.current = userId
    setPendingReady(false)
    setPendingDraw(null)
    setPendingError(null)
    if (authStatus !== 'authenticated' || !userId) return
    let active = true
    void readPendingAngelGiftDraw(userId).then((pending) => {
      if (active) { setPendingDraw(pending); setPendingReady(true) }
    }).catch(() => {
      if (active) setPendingError('无法读取上次抽取状态，暂不能发起新抽取。请稍后重新进入。')
    })
    return () => { active = false }
  }, [authStatus, authUser?.id])
  const load = useCallback(async (refresh = false) => {
    const userId = authUserRef.current
    const campaignId = selectedCampaignRef.current
    const sequence = ++requestSequence.current
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setLoadError(null)
    try {
      let next: AngelGiftPageData
      let requestedCampaign = campaignId
      try {
        next = await angelGiftApi.status(campaignId || undefined)
      } catch (error) {
        // A selected campaign may have ended since the previous refresh.
        if (!campaignId || !(error instanceof ApiError) || error.code !== 'CAMPAIGN_NOT_FOUND') throw error
        requestedCampaign = null
        next = await angelGiftApi.status()
      }
      if (!screenMounted.current || authUserRef.current !== userId || sequence !== requestSequence.current) return
      if (requestedCampaign && next.campaign?.id !== requestedCampaign) throw new Error('CAMPAIGN_MISMATCH')
      const visible = themes(next)
      if (visible.length > 0 && !visible.some((option) => option.id === next.campaign?.id)) {
        next = await angelGiftApi.status(visible[0].id)
        if (!screenMounted.current || authUserRef.current !== userId || sequence !== requestSequence.current) return
        if (next.campaign?.id !== visible[0].id || !themes(next).some((option) => option.id === next.campaign?.id)) throw new Error('CAMPAIGN_MISMATCH')
      }
      const selected = themes(next).find((option) => option.id === next.campaign?.id)?.id || null
      selectedCampaignRef.current = selected
      setSelectedCampaignId(selected)
      setPage(next)
      setHistory(next.history)
      setHistoryPage(1)
      setHistoryHasMore(next.historyHasMore)
    } catch (error) {
      if (screenMounted.current && sequence === requestSequence.current) setLoadError(angelGiftErrorPresentation(error, '天使的礼物暂时无法加载，请稍后重试。'))
    } finally {
      if (screenMounted.current && sequence === requestSequence.current) { setLoading(false); setRefreshing(false) }
    }
  }, [])

  useEffect(() => {
    requestSequence.current += 1
    selectedCampaignRef.current = null
    setDrawConfirmation(null)
    setSkipDrawConfirmationToday(false)
    drawConfirmationLock.current = false
    drawConfirmationBusyLock.current = false
    switchLock.current = false
    drawLock.current = false
    phaseRef.current = 'IDLE'
    setRevealPhase('IDLE')
    setDrawSpinStartedAt(0)
    setDrawing(false)
    refreshAfterReveal.current = false
    pendingCdPage.current=null
    setFinishedStage(undefined)
    setBatchDraws(null)
    setDrawResult(null)
    setSwitching(false)
    themeFade.set(1)
    setSelectedCampaignId(null)
    setPage(null)
    if (authStatus === 'authenticated' && authUser?.id) void load()
  }, [authStatus, authUser?.id, load, themeFade])

  const selectCampaign = useCallback(async (campaignId: string) => {
    if (!canSwitchAngelGiftCampaign(selectedCampaignRef.current, campaignId, switchLock.current || drawLock.current || drawConfirmationLock.current || Boolean(drawConfirmation))) return
    const previousId = selectedCampaignRef.current
    const userId = authUserRef.current
    const sequence = ++requestSequence.current
    switchLock.current = true
    setSwitching(true)
    setActionError(null)
    setHistoryError(null)
    setLoadingHistory(false)
    setSelectedBadge(null)
    setDrawResult(null)
    selectedCampaignRef.current = campaignId
    setSelectedCampaignId(campaignId)
    themeFade.set(0)
    try {
      const next = await angelGiftApi.status(campaignId)
      if (!screenMounted.current || authUserRef.current !== userId || sequence !== requestSequence.current) return
      if (next.campaign?.id !== campaignId || !themes(next).some((option) => option.id === campaignId)) throw new Error('CAMPAIGN_UNAVAILABLE')
      setPage(next)
      setHistory(next.history)
      setHistoryPage(1)
      setHistoryHasMore(next.historyHasMore)
    } catch (error) {
      if (screenMounted.current && sequence === requestSequence.current) {
        selectedCampaignRef.current = previousId
        setSelectedCampaignId(previousId)
        setActionError(angelGiftErrorPresentation(error, '所选主题暂不可用，请稍后重试。').message)
      }
    } finally {
      if (screenMounted.current && sequence === requestSequence.current) {
        switchLock.current = false
        setSwitching(false)
        themeFade.set(withTiming(1, { duration: reducedMotion ? 0 : 250 }))
      }
    }
  }, [drawConfirmation, reducedMotion, themeFade])

  const options = useMemo(() => themes(page), [page])
  const campaign = page?.campaign?.id === selectedCampaignId && options.some((option) => option.id === selectedCampaignId) ? page.campaign : null
  const preview = campaign?.status === 'SCHEDULED'
  // Android RN Modal opens a separate Dialog window; dismissing it can blank the
  // hardware-composited WebView rack while the actual request is still pending.
  // The CD confirmation remains in this screen's native window instead.
  const inlineCdConfirmation=Platform.OS==='android'&&Boolean(campaign?.cdShelf)
  const upcoming = page?.upcomingCampaign
  useEffect(() => {
    if (!upcoming?.startsAt) return
    const start = Date.parse(upcoming.startsAt)
    if (!Number.isFinite(start)) return
    let timer: ReturnType<typeof setTimeout>
    let attempts = 0
    const check = () => {
      clearTimeout(timer)
      const wait = start - Date.now()
      if (wait > 0) timer = setTimeout(check, Math.min(wait + 500, 2147483647))
      else if (AppState.currentState === 'active' && attempts < 3) {
        if (!drawLock.current && !switchLock.current) { attempts++; void load(true) }
        timer = setTimeout(check, 30000)
      }
    }
    check()
    const sub = AppState.addEventListener('change', state => { if (state === 'active') { attempts=0; check() } })
    return () => { clearTimeout(timer); sub.remove() }
  }, [upcoming?.id, upcoming?.startsAt, load])
  const selectedOption = options.find((option) => option.id === campaign?.id)
  const remainingDraws = selectedOption?.remainingDraws ?? null
  const canDraw = Boolean(
    campaign
    && page?.user
    && authUser?.id
    && pendingReady
    && !pendingError
    && !switching
    && campaign.status === 'ACTIVE'
    && campaign.prizePoolValid
    && (campaign.dailyDrawLimit === null || page.user.todayCount < campaign.dailyDrawLimit)
    && (campaign.totalDrawLimit === null || page.user.totalCount < campaign.totalDrawLimit),
  )
  const drawDisabled = useCallback((count: AngelGiftDrawCount) => !canDraw || Boolean(pendingDraw) || drawing || Boolean(batchDraws) || isAngelGiftDrawLocked(revealPhase)
    || drawConfirmationOpening || Boolean(drawConfirmation) || drawConfirmationBusy
    || !campaign || !page?.user || !canAffordAngelGiftDraw(page.user.balance, campaign.drawCost, remainingDraws, count),
  [batchDraws, canDraw, campaign, drawConfirmation, drawConfirmationBusy, drawConfirmationOpening, drawing, page, pendingDraw, remainingDraws, revealPhase])
  const revealedHiddenResult = useMemo(() => Boolean(
    drawResult?.badge
    && page?.campaign?.collection.visibleBadges.some((badge) => badge.id === drawResult.badge?.id && badge.isHidden),
  ), [drawResult, page])

  const dispatchReveal = useCallback((event: Parameters<typeof transitionAngelGiftReveal>[1]) => {
    const next = transitionAngelGiftReveal(phaseRef.current, event)
    if (next === phaseRef.current) return
    phaseRef.current = next
    setRevealPhase(next)
  }, [])

  const startRevealWhenReady = useCallback(() => {
    const state = readiness.current
    if (phaseRef.current === 'GALAXY_CHARGE' && state.result && state.image && state.charge) dispatchReveal('READY')
  }, [dispatchReveal])

  const onRequestStarted = useCallback(() => {
    dispatchReveal('REQUEST_STARTED')
    startRevealWhenReady()
  }, [dispatchReveal, startRevealWhenReady])
  const onMinimumChargeElapsed = useCallback(() => {
    readiness.current.charge = true
    startRevealWhenReady()
  }, [startRevealWhenReady])
  const onBadgeReady = useCallback(() => {
    readiness.current.image = true
    startRevealWhenReady()
  }, [startRevealWhenReady])
  const onRevealComplete = useCallback(() => {
    dispatchReveal('REVEAL_COMPLETE')
    setDrawing(false)
    if (refreshAfterReveal.current) {
      refreshAfterReveal.current = false
      void load(true)
    }
  }, [dispatchReveal, load])

  const closeCdReceipt=useCallback(()=>{
    const pending=pendingCdPage.current
    pendingCdPage.current=null
    if(pending&&pending.userId===authUserRef.current&&pending.campaignId===selectedCampaignRef.current){
      setPage(pending.data);setHistory(pending.data.history);setHistoryPage(1);setHistoryHasMore(pending.data.historyHasMore)
    }
    setBatchDraws(null);setFinishedStage(undefined);setDrawSpinStartedAt(0);drawLock.current=false
    if(refreshAfterReveal.current){refreshAfterReveal.current=false;void load(true)}
  },[load,setBatchDraws])
  const submitDraw = useCallback(async (count: AngelGiftDrawCount = 1, recovery = false) => {
    if (drawLock.current || (!canDraw && !recovery) || !campaign || !isAngelGiftCampaignBound(selectedCampaignRef.current, campaign.id) || switchLock.current || !page?.user || !authUser?.id || switching || !pendingReady || pendingError) return
    if (pendingDraw && (!recovery || pendingDraw.campaignId !== campaign.id || pendingDraw.drawCount !== count)) return
    if (recovery && !pendingDraw) return
    const remaining = page.campaignOptions.find((option) => option.id === campaign.id)?.remainingDraws ?? null
    if (!recovery && !canAffordAngelGiftDraw(page.user.balance, campaign.drawCost, remaining, count)) return
    const userId = authUser.id
    const request: PendingAngelGiftDraw = pendingDraw || { campaignId: campaign.id, idempotencyKey: randomUUID(), drawCount: count }
    drawLock.current = true
    pendingCdPage.current=null
    drawResultRef.current = null
    skipRequested.current = false
    readiness.current = { result: false, image: false, charge: false }
    if (count === 1 && !campaign.cdShelf) dispatchReveal('START')
    // Paint the already mounted CD rack while the durable request is confirmed.
    if(campaign.cdShelf)setDrawSpinStartedAt(Date.now())
    setDrawing(true)
    setActionError(null)
    setDrawResult(null)
    try {
      if (!pendingDraw) {
        try { await savePendingAngelGiftDraw(userId, request) } catch {
          setPendingError('无法保存抽取确认状态，本次没有发送请求。请重新进入后再试。')
          throw new Error('DRAW_STORAGE_UNAVAILABLE')
        }
        if (!screenMounted.current || authUserRef.current !== userId) return
        setPendingDraw(request)
      }
      const receipt = recovery ? await angelGiftApi.committed(request) : null
      if (!screenMounted.current || authUserRef.current !== userId || selectedCampaignRef.current !== request.campaignId) return
      const result = receipt ?? await angelGiftApi.draw({ campaignId: request.campaignId, idempotencyKey: request.idempotencyKey, drawCount: request.drawCount })
      if (!screenMounted.current || authUserRef.current !== userId) return
      try {
        await clearPendingAngelGiftDraw(userId)
        if (screenMounted.current && authUserRef.current === userId) setPendingDraw(null)
      } catch {
        setPendingError('结果已收到，但本地确认状态未能清除；重新进入后可安全核对。')
      }
      if (!screenMounted.current || authUserRef.current !== userId) return
      if (result.page?.campaign?.id === request.campaignId) {
        if(campaign.cdShelf)pendingCdPage.current={data:result.page,userId,campaignId:request.campaignId}
        else {setPage(result.page);setHistory(result.page.history);setHistoryPage(1);setHistoryHasMore(result.page.historyHasMore)}
        if (!visibleAngelGiftCampaigns(result.page.campaignOptions).some((option) => option.id === request.campaignId)) refreshAfterReveal.current = true
      } else {
        refreshAfterReveal.current = true
      }
      if (count !== 1 || campaign.cdShelf) {
        setFinishedStage(undefined)
        setReceiptTotals({total:result.duplicateTotal,required:result.duplicateRequired})
        setBatchDraws(result.draws)
        setDrawing(false)
        if (!campaign.cdShelf && refreshAfterReveal.current) { refreshAfterReveal.current = false; void load(true) }
        return
      }
      drawResultRef.current = result.draw
      setDrawResult(result.draw)
      readiness.current.result = true
      if (!result.draw.badge?.imageUrl) readiness.current.image = true
      if (skipRequested.current) {
        skipRequested.current = false
        dispatchReveal('SKIP')
        setDrawing(false)
        if (refreshAfterReveal.current) {
          refreshAfterReveal.current = false
          void load(true)
        }
      } else startRevealWhenReady()
    } catch (error) {
      if (!screenMounted.current || authUserRef.current !== userId) return
      skipRequested.current = false
      if (error instanceof ApiError && isConfirmedVoidedAngelGiftDraw(error.status, error.code)) {
        try {
          await clearMatchingPendingAngelGiftDraw(userId, request)
          const current = await readPendingAngelGiftDraw(userId)
          if (screenMounted.current && authUserRef.current === userId) {
            setPendingDraw(current)
            setActionError('上次执药已撤销并退款，请重新选择执药。')
            void load(true)
          }
        } catch {
          if (screenMounted.current && authUserRef.current === userId) setPendingError('无法清理上次执药状态，请重新进入核对。')
        }
      } else if (!recovery && error instanceof ApiError && isDefinitiveAngelGiftDrawRejection(error.code)) {
        try { await clearPendingAngelGiftDraw(userId); setPendingDraw(null) } catch { setPendingError('无法清除上次抽取状态，请重新进入后核对。') }
        setActionError(getUserFacingErrorMessage(error, '结果暂未确认，请稍后重试。'))
      } else {
        setActionError(error instanceof Error && error.message === 'DRAW_STORAGE_UNAVAILABLE' ? '本次抽取没有发送，请重新进入后再试。' : '结果暂未确认。请使用原请求重试，避免重复扣费。')
      }
      if (count === 1 && !campaign.cdShelf) dispatchReveal('FAILED')
      drawLock.current = false
      setDrawSpinStartedAt(0)
      setDrawing(false)
    }
  }, [authUser, campaign, canDraw, dispatchReveal, load, page, pendingDraw, pendingError, pendingReady, setBatchDraws, startRevealWhenReady, switching])

  const requestDraw = useCallback(async (count: AngelGiftDrawCount) => {
    if (drawConfirmationLock.current || drawLock.current || drawDisabled(count) || !campaign) return
    const confirmation = getAngelGiftDrawConfirmation(
      count,
      campaign.drawCost,
      campaign.collection.visibleOwnedCount,
      campaign.collection.visibleTotalCount,
      campaign.id,
    )
    if (!confirmation) {
      void submitDraw(count)
      return
    }

    setSkipDrawConfirmationToday(false)
    drawConfirmationLock.current = true
    setDrawConfirmationOpening(true)
    try {
      let skippedToday = false
      try {
        skippedToday = await isAngelGiftDrawConfirmationSkippedToday(confirmation.kind, SecureStore)
      } catch {
        // A local preference read failure must keep the confirmation visible.
      }
      if (!screenMounted.current || selectedCampaignRef.current !== confirmation.campaignId) return
      if (skippedToday) void submitDraw(count)
      else setDrawConfirmation(confirmation)
    } finally {
      drawConfirmationLock.current = false
      if (screenMounted.current) setDrawConfirmationOpening(false)
    }
  }, [campaign, drawDisabled, setSkipDrawConfirmationToday, submitDraw])

  const confirmRequestedDraw = useCallback(async () => {
    const requested = drawConfirmation
    if (!requested || drawConfirmationBusyLock.current || drawLock.current) return
    drawConfirmationBusyLock.current = true
    setDrawConfirmationBusy(true)
    try {
      if (!screenMounted.current || selectedCampaignRef.current !== requested.campaignId) return
      if (skipDrawConfirmationToday) {
        try {
          await saveAngelGiftDrawConfirmationSkipToday(requested.kind, SecureStore)
        } catch {
          if (screenMounted.current) setActionError('本日提醒设置未能保存；本次确认仍会继续。')
        }
      }
      if (!screenMounted.current || selectedCampaignRef.current !== requested.campaignId) return
      setDrawConfirmation(null)
      drawConfirmationLock.current = false
      void submitDraw(requested.count)
    } finally {
      drawConfirmationBusyLock.current = false
      if (screenMounted.current) setDrawConfirmationBusy(false)
    }
  }, [drawConfirmation, skipDrawConfirmationToday, submitDraw])

  const cancelRequestedDraw = useCallback(() => {
    if (drawConfirmationBusyLock.current) return
    drawConfirmationLock.current = false
    setDrawConfirmation(null)
    setSkipDrawConfirmationToday(false)
  }, [setDrawConfirmation, setSkipDrawConfirmationToday])

  const skipReveal = useCallback(() => {
    const phase = phaseRef.current
    if (phase === 'IDLE' || phase === 'ERROR' || phase === 'RESULT_IDLE') return
    if (!drawResultRef.current) {
      skipRequested.current = true
      return
    }
    skipRequested.current = false
    dispatchReveal('SKIP')
    setDrawing(false)
    if (refreshAfterReveal.current) {
      refreshAfterReveal.current = false
      void load(true)
    }
  }, [dispatchReveal, load])

  const dismissReveal = useCallback(() => {
    if (revealPhase !== 'RESULT_IDLE' && revealPhase !== 'BADGE_POPUP' && revealPhase !== 'ERROR') return
    dispatchReveal('RESET')
    drawLock.current = false
    skipRequested.current = false
    setDrawing(false)
  }, [dispatchReveal, revealPhase])

  const drawAgain = useCallback(() => {
    if (revealPhase !== 'RESULT_IDLE' && revealPhase !== 'BADGE_POPUP') return
    dispatchReveal('RESET')
    drawLock.current = false
    skipRequested.current = false
    drawResultRef.current = null
    setDrawResult(null)
    requestAnimationFrame(() => { void requestDraw(1) })
  }, [dispatchReveal, requestDraw, revealPhase])

  const handleRevealEvent = useCallback((event: AngelGiftRevealEvent) => {
    if (event === 'REQUEST_STARTED') onRequestStarted()
    else if (event === 'REVEAL_COMPLETE') onRevealComplete()
    else dispatchReveal(event)
  }, [dispatchReveal, onRequestStarted, onRevealComplete])

  const loadMoreHistory = useCallback(async () => {
    if (!campaign || loadingHistory || !historyHasMore) return
    const campaignId = campaign.id
    const sequence = requestSequence.current
    setLoadingHistory(true)
    setHistoryError(null)
    const nextPage = historyPage + 1
    try {
      const result = await angelGiftApi.history(campaign.id, nextPage)
      if (!screenMounted.current || sequence !== requestSequence.current || selectedCampaignRef.current !== campaignId) return
      setHistory((current) => [...current, ...result.items])
      setHistoryPage(result.page)
      setHistoryHasMore(result.hasMore)
    } catch (error) {
      if (screenMounted.current && sequence === requestSequence.current && selectedCampaignRef.current === campaignId) setHistoryError(angelGiftErrorPresentation(error, '记录暂时无法加载。').message)
    } finally {
      if (screenMounted.current && sequence === requestSequence.current && selectedCampaignRef.current === campaignId) setLoadingHistory(false)
    }
  }, [campaign, historyHasMore, historyPage, loadingHistory])

  if (loading && !page) {
    return <Screen><View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /><Text style={[styles.meta, { color: theme.colors.textMuted }]}>正在读取本期状态…</Text></View></Screen>
  }

  return (
    <Screen>
      <WebStageHost ref={stageHost} viewportRef={stageViewport} onRackDrag={onRackDrag} style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <View importantForAccessibility={inlineCdConfirmation&&drawConfirmation?'no-hide-descendants':'auto'} style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="返回E院中心" onPress={() => router.back()} style={styles.backButton} hitSlop={8}>
            <Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text>
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>天使的礼物</Text>
            <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{page?.moduleSubtitle || (campaign?.cdShelf ? '唱片收藏柜' : '收藏每一枚属于你的星光')}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="刷新天使的礼物" disabled={drawing || switching || Boolean(batchDraws) || isAngelGiftDrawLocked(revealPhase)} onPress={() => { if (!drawLock.current && !switchLock.current) void load(true) }} style={styles.refreshButton} hitSlop={8}>
            <Text style={[styles.refreshGlyph, { color: theme.colors.accent }]}>↻</Text>
          </Pressable>
        </View>

        <DeckHost hidden={!!campaign?.cdShelf && (drawing||!!batchDraws||Boolean(inlineCdConfirmation&&drawConfirmation))} avoid={avoidDraw}>
        <View ref={stageViewport} collapsable={false} importantForAccessibility={inlineCdConfirmation&&drawConfirmation?'no-hide-descendants':'auto'} style={{flex:1}} onLayout={()=>stageHost.current?.refresh()}>
        <FlatList
          ref={stageList}
          scrollEnabled={!campaign?.cdShelf||(!drawing&&!batchDraws&&!(inlineCdConfirmation&&drawConfirmation))}
          removeClippedSubviews={!campaign?.cdShelf}
          data={campaign?.cdShelf || preview ? [] : campaign?.collection.visibleBadges || []}
          keyExtractor={(badge) => badge.id}
          numColumns={2}
          columnWrapperStyle={{ justifyContent: 'space-between', marginBottom: 12 }}
          renderItem={renderBadge}
          initialNumToRender={6}
          maxToRenderPerBatch={4}
          windowSize={5}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          onLayout={e => { stageScrollBounds.current.viewport=e.nativeEvent.layout.height;checkDock({list:e.nativeEvent.layout.height}) }}
          onContentSizeChange={(_width,height)=>{stageScrollBounds.current.content=height}}
          onScroll={onScroll}
          scrollEventThrottle={campaign?.cdShelf?32:16}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} enabled={!drawing && !switching && !batchDraws && !isAngelGiftDrawLocked(revealPhase)} onRefresh={() => { if (!drawLock.current && !switchLock.current) void load(true) }} tintColor={theme.colors.accent} />}
          ListHeaderComponent={<View>
          {options.length ? <View style={styles.themeTabs}>
            {options.map((option) => <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: selectedCampaignId === option.id, disabled: drawing || switching || Boolean(batchDraws) || drawConfirmationOpening || Boolean(drawConfirmation) || isAngelGiftDrawLocked(revealPhase) }} disabled={drawing || switching || Boolean(batchDraws) || drawConfirmationOpening || Boolean(drawConfirmation) || isAngelGiftDrawLocked(revealPhase)} onPress={() => void selectCampaign(option.id)} style={[styles.themeButton, { flex:1, borderWidth:1,borderRadius:10,borderColor:selectedCampaignId===option.id?"#ae7843":theme.colors.border,backgroundColor:selectedCampaignId===option.id?"#341d1d":theme.colors.surface }]}><Text style={{fontSize:11,color:selectedCampaignId===option.id?"#ffd78a":theme.colors.textMuted}}>{option.status==="ACTIVE"?"进行中":"即将开始"}</Text>
              <Text numberOfLines={2} style={[styles.themeTitle, { color: selectedCampaignId === option.id ? "#fff3d8" : theme.colors.textMuted, fontWeight: selectedCampaignId === option.id ? '700' : '500' }]}>{option.title}</Text>
              {selectedCampaignId === option.id ? <View style={[styles.themeUnderline, { backgroundColor: theme.colors.accent }]} /> : null}
            </Pressable>)}
          </View> : null}
          {switching ? <View style={styles.themeLoading}><ActivityIndicator color={theme.colors.accent} /></View> : null}
          {loadError ? <ErrorView title={loadError.title} message={loadError.message} onRetry={() => { if (!loading) void load() }} /> : null}
          {campaign && page && !switching ? (
            <Animated.View style={themeTransitionStyle} onLayout={e => checkDock({ campaignTop: e.nativeEvent.layout.y })}>
              {preview && upcoming && <View>
                {upcoming.visualUrl ? <Image source={{uri:upcoming.visualUrl}} resizeMode="contain" style={{width:'100%',height:120}}/> : null}
                <Text style={{color:theme.colors.text}}>{upcoming.title} · {upcoming.startsAt && Number.isFinite(Date.parse(upcoming.startsAt)) ? new Date(Date.parse(upcoming.startsAt)+28800000).toISOString().slice(0,16).replace('T',' ')+' 北京时间开始' : '待开启'}</Text>
              </View>}
              <View onLayout={(event) => { poolBounds.current = event.nativeEvent.layout }}>
                {!campaign.cdShelf && !preview && <GalaxyPool
                  reduced={Boolean(reducedMotion)}
                  active={motion.active && poolVisible && !revealing}
                  quality={motion.quality}
                  clock={motion.clock}
                  rotation={motion.rotation}
                  charge={motion.charge}
                />}
              </View>

              <DiscRoom scopeKey={authUser?.id+':'+campaign.id} duplicateTotal={receiptTotals.total} duplicateRequired={receiptTotals.required} failure={()=>setFinishedStage(batchDraws?.[0]?.id)} shelf={campaign.cdShelf} title={campaign.title} waiting={drawing} drawSpinStartedAt={drawSpinStartedAt} draws={batchDraws && finishedStage!==batchDraws[0]?.id?batchDraws:null} complete={closeCdReceipt} blocked={drawing || switching || !!drawConfirmation || overlayVisible || drawConfirmationOpening} key={authUser?.id + campaign.id} campaignId={campaign.id} preview={preview} reduced={Boolean(reducedMotion)}>
              {preview ? <RankingEntries campaignId={campaign.id} blocked={switching}/> : null}
              {!preview && <>
              <View style={[styles.statsRow, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]} onLayout={e => checkDock({ stats: e.nativeEvent.layout.y })} testID="angel-gift-balanced-stats">
                <Stat label="挂号费" value={page.user ? String(page.user.balance) : '—'} />
                <Stat label="累计抽取" value={page.user ? String(page.user.totalCount) : '—'} />
              </View>

              <View style={styles.drawSection} onLayout={e => checkDock({ section: e.nativeEvent.layout.y })}>
                <View style={styles.drawActions} onLayout={e => checkDock({ row: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height })}>
                  {([1, 5, 10] as const).map((count) => <Pressable key={count} accessibilityRole="button" accessibilityLabel={`${count === 1 ? '单抽' : `${count}连抽`}，预计消耗 ${campaign.drawCost * count} 挂号费`} accessibilityState={{ disabled: drawDisabled(count) }} disabled={drawDisabled(count)} onPress={() => void requestDraw(count)} testID={count === 1 ? 'angel-gift-draw' : `angel-gift-draw-${count}`} style={({ pressed }) => [styles.drawOption, { borderColor: drawPalette.border, backgroundColor: drawDisabled(count) ? drawPalette.disabled : pressed ? drawPalette.pressed : drawPalette.background }, campaign.cdShelf && !drawDisabled(count) ? { backgroundColor: count === 1 ? "#dab181" : "#402f30", borderColor:"#ac845f" } : null, pressed && !drawDisabled(count) ? styles.drawOptionPressed : null]}>
                    <Text style={[styles.drawOptionText, { color: campaign.cdShelf && !drawDisabled(count) ? count === 1 ? "#34231a" : "#f5d9b9" : drawPalette.title }]}>{campaign.cdShelf ? "执药 "+count+" 次" : count === 1 ? '单抽' : `${count} 连抽`}</Text>
                    <Text style={[styles.drawOptionCost, { color: campaign.cdShelf && !drawDisabled(count) ? count === 1 ? "#503421" : "#eacfa9" : drawPalette.cost }]}>{campaign.drawCost * count} 挂号费</Text>
                  </Pressable>)}
                </View>
                {campaign.cdShelf ? <Text style={[styles.meta, { color: theme.colors.textMuted,opacity:drawing?1:0 }]}>正在确认抽取结果…</Text> : drawing ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>正在确认抽取结果…</Text> : null}
                {pendingDraw && (!campaign.cdShelf||(!drawing&&!batchDraws)) ? <View style={styles.pendingBlock}>
                  <Text style={[styles.meta, { color: theme.colors.textMuted }]}>上次 {pendingDraw.drawCount} 次抽取尚待确认；重试使用同一请求标识。</Text>
                  <ActionButton title="确认上次抽取" onPress={() => void submitDraw(pendingDraw.drawCount, true)} disabled={drawing || switching || !pendingReady || Boolean(pendingError) || campaign.id !== pendingDraw.campaignId || isAngelGiftDrawLocked(revealPhase)} />
                  {campaign.id !== pendingDraw.campaignId ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>请先选择上次抽取的主题；若主题已不在列表，请联系管理员核对。</Text> : null}
                </View> : null}
                {pendingError ? <InlineNotice message={pendingError} tone="danger" /> : null}
                {__DEV__ ? <Pressable accessibilityRole="button" onPress={() => router.push('/angel-gift/reveal-preview')} style={styles.devPreviewEntry}><Text style={[styles.meta, { color: theme.colors.accent }]}>开发预览：抽卡稀有度</Text></Pressable> : null}
                {!campaign.prizePoolValid ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期奖品暂不可用。</Text> : null}
                {campaign.status !== 'ACTIVE' ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>当前主题未开放抽取。</Text> : null}
                {page.user && campaign.dailyDrawLimit !== null && page.user.todayCount >= campaign.dailyDrawLimit
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>今日抽取次数已达上限。</Text> : null}
                {page.user && campaign.totalDrawLimit !== null && page.user.totalCount >= campaign.totalDrawLimit
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期抽取次数已达上限。</Text> : null}
                {actionError ? <InlineNotice message={actionError} tone="danger" /> : null}
              </View>

              {drawResult && revealPhase === 'IDLE' ? (
                <View style={[styles.resultSection, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]} accessibilityLiveRegion="polite">
                  <SectionHeading>本次结果</SectionHeading>
                  {drawResult.badge?.imageUrl ? <BadgeArtwork id={drawResult.badge.id} imageUrl={drawResult.badge.imageUrl} rarity={drawResult.badge.rarity || ''} size={136} mode="gallery" reduced={Boolean(reducedMotion)} active={false} accessibilityLabel={drawResult.badge.name} /> : null}
                  <Text style={[styles.resultTitle, { color: theme.colors.text }]}>{resultTitle(drawResult)}</Text>
                  <Text style={[styles.body, { color: theme.colors.text }]}>{drawResult.prizeName}</Text>
                  {drawResult.rewardAmount ? <Text style={[styles.body, { color: theme.colors.success }]}>挂号费 +{drawResult.rewardAmount}</Text> : null}
                  {revealedHiddenResult ? <InlineNotice message="隐藏款已揭晓，收藏列表已更新。" tone="success" /> : null}
                  <Text style={[styles.meta, { color: theme.colors.textMuted }]}>余额：{drawResult.balanceAfter} 挂号费</Text>
                </View>
              ) : null}

              <RankingEntries campaignId={campaign.id} currentDraws={page.user?.totalCount} blocked={drawing || switching || Boolean(batchDraws) || drawConfirmationOpening || Boolean(drawConfirmation) || isAngelGiftDrawLocked(revealPhase)}/>
              <View style={styles.collectionSection}>
                {campaign.cdShelf ? <SectionHeading>本期药柜</SectionHeading> : <SectionHeading>勋章柜</SectionHeading>}
                <Text style={[styles.body, { color: theme.colors.textMuted }]}>已拥有 {campaign.collection.visibleOwnedCount} / {campaign.collection.visibleTotalCount}</Text>
                <DiscCabinet />
                <Pressable accessibilityRole="button" accessibilityLabel="打开余药架" onPress={() => router.push({ pathname: '/angel-gift/pharmacy', params: { campaignId: campaign.id } })} style={[styles.pharmacyEntry, { borderBottomColor: theme.colors.border }]}>
                  <Text style={[styles.pharmacyTitle, { color: theme.colors.text }]}>余药架</Text>
                  <Text style={[styles.pharmacyCount, { color: theme.colors.textMuted }]}>{page.duplicate ? `${page.duplicate.total} 枚 · 可回收 ${page.duplicate.recyclableCount}` : '数量暂不可用'}</Text>
                  <Text style={{ color: theme.colors.accent, fontSize: 20 }}>›</Text>
                </Pressable>
                {campaign.collection.hiddenRevealedCount > 0
                  ? <Text style={[styles.meta, { color: theme.colors.accent }]}>已揭晓隐藏款 {campaign.collection.hiddenRevealedCount} 枚</Text> : null}
                {campaign.collection.collectionRewardRevealed
                  ? <Text style={[styles.meta, { color: theme.colors.accent }]}>系列奖励已揭晓</Text> : null}
                {campaign.collection.collectionComplete
                  ? <Text style={[styles.meta, { color: theme.colors.success }]}>本期收藏已完成</Text> : null}
                {campaign.collection.visibleBadges.length === 0
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>暂无可展示的收藏项目。</Text> : null}
              </View>

              </>}
              </DiscRoom>
            </Animated.View>
          ) : null}
          {!loadError && page && !campaign && !switching ? (
            <View style={styles.emptyState}>
              <Text style={[styles.sectionHeading, { color: theme.colors.text }]}>暂无进行中的主题</Text>
              <Text style={[styles.body, { color: theme.colors.textMuted }]}>新主题开放后会显示在这里。</Text>
            </View>
          ) : null}
          </View>}
          ListFooterComponent={campaign && !preview && !switching ? <View style={styles.historySection}>
            <SectionHeading>最近记录</SectionHeading>
            {history.length ? history.map((item) => <HistoryRow key={item.id} item={item} />) : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>暂无记录。</Text>}
            {historyError ? <InlineNotice message={historyError} tone="danger" /> : null}
            {historyHasMore ? <ActionButton title={loadingHistory ? '正在加载…' : '查看更多记录'} onPress={() => void loadMoreHistory()} disabled={loadingHistory} /> : null}
          </View> : null}
        />
        </View>
        </DeckHost>
        {revealVisible ? <AngelGiftReveal
          phase={revealPhase}
          draw={drawResult}
          error={actionError}
          clock={motion.clock}
          quality={motion.quality}
          reduced={Boolean(reducedMotion)}
          canDrawAgain={canDraw && !pendingDraw && !pendingError}
          onEvent={handleRevealEvent}
          onMinimumChargeElapsed={onMinimumChargeElapsed}
          onBadgeReady={onBadgeReady}
          onSkip={skipReveal}
          onDismiss={dismissReveal}
          onDrawAgain={drawAgain}
          onViewCollection={() => { dismissReveal(); if (campaign) router.push({ pathname: '/angel-gift/pharmacy', params: { campaignId: campaign.id } }) }}
        /> : null}
        {batchDraws && campaign?.cdShelf ? finishedStage!==batchDraws[0]?.id ? null : <DiscAwards draws={batchDraws} shelf={campaign.cdShelf} reduced={Boolean(reducedMotion)} close={closeCdReceipt} /> : batchDraws ? <AngelGiftBatchReveal draws={batchDraws} reduced={Boolean(reducedMotion)} onClose={() => { setBatchDraws(null); drawLock.current = false }} /> : null}
        {selectedBadge?.isOwned ? <OwnedBadgeViewer badge={selectedBadge} reduced={Boolean(reducedMotion)} enabled={motion.sensorActive} clock={motion.clock} onClose={() => setSelectedBadge(null)} /> : null}
        {drawConfirmation ? <DrawConfirmationLayer inline={inlineCdConfirmation} onRequestClose={cancelRequestedDraw}>
          <View style={[styles.confirmationScrim, { backgroundColor: theme.colors.modalScrim, paddingTop: (inlineCdConfirmation?0:insets.top) + 16, paddingBottom: (inlineCdConfirmation?0:insets.bottom) + 16 }]}>
            <View accessibilityViewIsModal style={[styles.confirmationDialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
              <Text accessibilityRole="header" style={[styles.confirmationTitle, { color: theme.colors.text }]}>{drawConfirmation.title}</Text>
              <Text style={[styles.confirmationMessage, { color: theme.colors.textMuted }]}>{drawConfirmation.message}</Text>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: skipDrawConfirmationToday, disabled: drawConfirmationBusy }} disabled={drawConfirmationBusy} onPress={() => setSkipDrawConfirmationToday((value) => !value)} style={styles.confirmationPreference}>
                <View style={[styles.confirmationCheckbox, { borderColor: theme.colors.border, backgroundColor: skipDrawConfirmationToday ? drawPalette.primary : theme.colors.surface }]}><Text style={{ color: drawPalette.primaryText, fontWeight: '700' }}>{skipDrawConfirmationToday ? '✓' : ''}</Text></View>
                <Text style={[styles.confirmationPreferenceText, { color: theme.colors.textMuted }]}>本日不再提醒</Text>
              </Pressable>
              <View style={styles.confirmationActions}>
                <Pressable accessibilityRole="button" accessibilityState={{ busy: drawConfirmationBusy, disabled: drawConfirmationBusy }} disabled={drawConfirmationBusy} onPress={() => void confirmRequestedDraw()} style={({ pressed }) => [styles.confirmationPrimary, { backgroundColor: drawPalette.primary, borderColor: drawPalette.border }, pressed ? styles.confirmationPressed : null]}>
                  {drawConfirmationBusy ? <ActivityIndicator size="small" color={drawPalette.primaryText} /> : null}
                  <Text style={[styles.confirmationButtonText, { color: drawPalette.primaryText }]}>{drawConfirmation.count === 1 ? '继续抽取' : '确认抽取'}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityState={{ disabled: drawConfirmationBusy }} disabled={drawConfirmationBusy} onPress={cancelRequestedDraw} style={[styles.confirmationCancel, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}>
                  <Text style={[styles.confirmationButtonText, { color: theme.colors.text }]}>取消</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </DrawConfirmationLayer> : null}
      </WebStageHost>
    </Screen>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme()
  return <View style={styles.stat}><Text style={[styles.statValue, { color: theme.colors.text }]}>{value}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{label}</Text></View>
}

function DrawConfirmationLayer({inline,onRequestClose,children}:{inline:boolean;onRequestClose:()=>void;children:React.ReactNode}){
  useEffect(()=>{
    if(!inline)return
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{onRequestClose();return true})
    return ()=>back.remove()
  },[inline,onRequestClose])
  if(inline)return <View accessibilityViewIsModal testID="angel-gift-inline-confirmation" style={styles.confirmationInline}>{children}</View>
  return <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onRequestClose}>{children}</Modal>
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
  themeTabs: { minHeight: 54, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center', gap: 8, marginVertical: 10 },
  themeButton: { maxWidth: '46%', minWidth: 100, minHeight: 76, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  themeTitle: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  themeUnderline: { width: 24, height: 2, borderRadius: 1, position: 'absolute', bottom: 5 },
  themeLoading: { minHeight: 180, alignItems: 'center', justifyContent: 'center' },
  drawActions: { flexDirection: 'row', gap: 8 },
  drawOption: { flex: 1, minHeight: 50, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  drawOptionPressed: { transform: [{ scale: 0.985 }] },
  drawOptionText: { fontSize: 14, fontWeight: '700' },
  drawOptionCost: { fontSize: 10, marginTop: 2 },
  pendingBlock: { gap: 8 },
  content: { paddingHorizontal: 12, paddingBottom: 36 },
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
  stat: { flex: 1, gap: 3, alignItems: 'center' },
  statValue: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  drawSection: { paddingVertical: 18, gap: 12 },
  devPreviewEntry: { minHeight: 44, justifyContent: 'center' },
  actionButton: { minHeight: 48, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  actionText: { fontSize: 15, fontWeight: '700' },
  resultSection: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 18, gap: 8 },
  revealedBadgeImage: { alignSelf: 'center', width: 92, height: 92, marginVertical: 4 },
  sectionHeading: { fontSize: 17, fontWeight: '700', marginBottom: 5 },
  resultTitle: { fontSize: 15, fontWeight: '700' },
  notice: { fontSize: 13, lineHeight: 19, marginTop: 3 },
  confirmationInline:{position:'absolute',left:0,right:0,top:0,bottom:0,zIndex:40},
  confirmationScrim: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  confirmationDialog: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 20, gap: 12, maxWidth: 480, width: '100%', alignSelf: 'center' },
  confirmationTitle: { fontSize: 18, fontWeight: '700' },
  confirmationMessage: { fontSize: 14, lineHeight: 21 },
  confirmationPreference: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  confirmationCheckbox: { width: 20, height: 20, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  confirmationPreferenceText: { fontSize: 13 },
  confirmationActions: { flexDirection: 'column', gap: 8, marginTop: 4 },
  confirmationPrimary: { width: '100%', minHeight: 48, borderWidth: 1, borderRadius: 9, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' },
  confirmationCancel: { width: '100%', minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
  confirmationButtonText: { fontSize: 15, fontWeight: '700' },
  confirmationPressed: { opacity: 0.84 },
  collectionSection: { paddingTop: 20, paddingBottom: 18 },
  pharmacyEntry: { minHeight: 48, marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  pharmacyTitle: { flex: 1, fontSize: 14, fontWeight: '700' },
  pharmacyCount: { fontSize: 12 },
  historySection: { paddingTop: 18, gap: 3 },
  historyRow: { minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10 },
  historyCopy: { flex: 1, gap: 2 },
  historyTitle: { fontSize: 13, fontWeight: '600' },
  historyReward: { fontSize: 13, fontWeight: '700' },
  errorBlock: { paddingTop: 28, gap: 10 },
  emptyState: { paddingTop: 28, gap: 10 },
})
