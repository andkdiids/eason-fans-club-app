import {useNativePopupBlocker} from '@/src/lib/native-popup-priority'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import Svg, { Circle, Path } from 'react-native-svg'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { checkinApi } from '@/src/api/checkin'
import { homeApi } from '@/src/api/home'
import { displayReadCache, dailyDisplayKey, DAILY_DISPLAY_MAX_AGE } from '@/src/lib/display-read-cache'
import { pointsApi } from '@/src/api/points'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { canLoadAuthenticatedData } from '@/src/auth/lifecycle'
import { ErrorView } from '@/src/components/ErrorView'
import { AppHeader } from '@/src/components/AppHeader'
import { Avatar } from '@/src/components/Avatar'
import { AccountSwitcherSheet } from '@/src/components/AccountSwitcherSheet'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useEcenterCenter } from '@/src/components/EcenterSheet'
import { HomeHeroCarousel } from '@/src/components/HomeHeroCarousel'
import { Screen } from '@/src/components/Screen'
import { useTabInteraction } from '@/src/components/TabInteractionContext'
import { homeDailyStatusLabels } from '@/src/lib/home-daily-status'
import { useReduceMotion } from '@/src/lib/use-reduce-motion'
import { areHomeHeroSlidesEqual, forgetCachedGlobalHomeHeroImage, getCachedGlobalHomeHeroSlides, rememberGlobalHomeHeroSlides, type HomeHeroSlide } from '@/src/lib/home-hero'
import { persistGlobalHomeHeroSlides } from '@/src/lib/home-hero-storage'
import { getCachedHeroMedia } from '@/src/lib/home-hero-media-cache'
import { resolveHomeIdentity } from '@/src/lib/home-identity'
import type { CheckinStatus, PointsToday, PrescriptionStatus } from '@/src/types/phase5'
import { useAppTheme, useAppearancePreference } from '@/src/theme'
import type { HomeReadOnlySnapshot } from '@/src/lib/phase6a'

const numberFormat = new Intl.NumberFormat('zh-CN')
const HOME_HERO_FALLBACK = require('../../assets/images/home-hero-fallback.png')

function formatNumber(value: number | null) {
  return value === null ? '—' : numberFormat.format(value)
}

function ThemeToggleGlyph({ isDark, color }: { isDark: boolean; color: string }) {
  return (
    <Svg accessibilityElementsHidden width={24} height={24} viewBox="0 0 24 24">
      {isDark ? (
        <>
          <Circle cx={12} cy={12} r={4.1} fill="none" stroke={color} strokeWidth={1.7} />
          <Path d="M12 2.5v2.1M12 19.4v2.1M2.5 12h2.1M19.4 12h2.1M5.28 5.28l1.49 1.49m10.46 10.46 1.49 1.49m0-13.44-1.49 1.49M6.77 17.23l-1.49 1.49" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
        </>
      ) : (
        <Path d="M20.15 14.05A8.5 8.5 0 0 1 9.95 3.85 8.75 8.75 0 1 0 20.15 14.05Z" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </Svg>
  )
}

export default function HomeScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, authReady, user } = useAuth()
  const { open: openEcenter, dismiss: dismissEcenter, setHomeFocused } = useEcenterCenter()
  const { toggleResolvedAppearanceAt } = useAppearancePreference()
  const { register } = useTabInteraction()
  const reduceMotion = useReduceMotion()
  const themeButtonScale = useSharedValue(1)
  const scrollRef = useRef<ScrollView>(null)
  const loadEpoch = useRef(0)
  const pointsEpoch = useRef(0)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; loadEpoch.current += 1; pointsEpoch.current += 1 } }, [])
  const [heroSlides, setHeroSlides] = useState<HomeHeroSlide[]>(getCachedGlobalHomeHeroSlides)
  const heroSlidesRef = useRef(heroSlides)
  const pendingHeroSlidesRef = useRef<HomeHeroSlide[] | null>(null)
  const [snapshot, setSnapshot] = useState<HomeReadOnlySnapshot | null>(() => status === 'authenticated' ? displayReadCache.peek<HomeReadOnlySnapshot>(dailyDisplayKey('home'), DAILY_DISPLAY_MAX_AGE) : null)
  const [checkin, setCheckin] = useState<CheckinStatus | null>(null)
  const [prescription, setPrescription] = useState<PrescriptionStatus | null>(null)
  const [points, setPoints] = useState<PointsToday | null>(null)
  const [accountMenu, setAccountMenu] = useState(false)
  const [accountSwitcher, setAccountSwitcher] = useState(false)
  const safeInsets = useSafeAreaInsets()
  useEffect(() => { setAccountMenu(false); setAccountSwitcher(false) }, [user?.id])
  useNativePopupBlocker(accountMenu||accountSwitcher)
  const dataOwnerRef = useRef<string | null>(null)
  const [dataOwner, setDataOwner] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useFocusEffect(useCallback(() => {
    setHomeFocused(true)
    return () => {
      setHomeFocused(false)
      setAccountMenu(false)
      setAccountSwitcher(false)
      dismissEcenter()
    }
  }, [dismissEcenter, setHomeFocused]))

  const scrollToTop = useCallback(() => scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion }), [reduceMotion])
  const tabHandlers = useMemo(() => ({ reselect: scrollToTop }), [scrollToTop])

  const toggleTheme = useCallback(() => {
    toggleResolvedAppearanceAt()
  }, [toggleResolvedAppearanceAt])
  const themeButtonFeedbackStyle = useAnimatedStyle(() => ({ transform: [{ scale: themeButtonScale.value }] }))
  const pressThemeButtonIn = useCallback(() => {
    // SharedValue is mutated intentionally; the press feedback runs on the UI thread.
    // eslint-disable-next-line react-hooks/immutability
    themeButtonScale.value = withTiming(0.96, { duration: 80, easing: Easing.out(Easing.quad) })
  }, [themeButtonScale])
  const pressThemeButtonOut = useCallback(() => {
    // eslint-disable-next-line react-hooks/immutability
    themeButtonScale.value = withTiming(1, { duration: 80, easing: Easing.out(Easing.quad) })
  }, [themeButtonScale])

  useEffect(() => register('home', tabHandlers), [register, tabHandlers])

  const commitHeroSlides = useCallback((slides: HomeHeroSlide[]) => {
    heroSlidesRef.current = slides
    setHeroSlides(slides)
  }, [])

  const handleHeroImageLoad = useCallback((imageUrl: string) => {
    const pending = pendingHeroSlidesRef.current
    if (pending?.[0]?.imageUrl === imageUrl) {
      rememberGlobalHomeHeroSlides(pending)
      persistGlobalHomeHeroSlides(pending)
      pendingHeroSlidesRef.current = null
    }
  }, [])

  const handleHeroImageError = useCallback((imageUrl: string) => {
    const pending = pendingHeroSlidesRef.current
    if (pending?.some((slide) => slide.imageUrl === imageUrl)) {
      pendingHeroSlidesRef.current = null
      commitHeroSlides(getCachedGlobalHomeHeroSlides())
      return
    }
    const cached = getCachedGlobalHomeHeroSlides()
    if (cached.some((slide) => slide.imageUrl === imageUrl)) {
      const remaining = forgetCachedGlobalHomeHeroImage(imageUrl)
      persistGlobalHomeHeroSlides(remaining)
      commitHeroSlides(remaining)
    }
  }, [commitHeroSlides])

  const load = useCallback(async (refresh = false) => {
    if (!canLoadAuthenticatedData(status, authReady)) {
      setRefreshing(false)
      return
    }
    const requestId = ++loadEpoch.current
    // Keep the last successful image visible while the global slide list refreshes independently.
    void homeApi.hero().then(async (slides) => {
      if (requestId !== loadEpoch.current || slides.length === 0) return
      if (areHomeHeroSlidesEqual(heroSlidesRef.current, slides)) { persistGlobalHomeHeroSlides(slides); return }
      let preloaded: boolean | void = Boolean(getCachedHeroMedia(slides[0].imageUrl))
      if(!preloaded)try { preloaded = await Image.prefetch(slides[0].imageUrl) } catch { return }
      if (preloaded === false || requestId !== loadEpoch.current) return
      pendingHeroSlidesRef.current = slides
      commitHeroSlides(slides)
    }).catch(() => undefined)
    if (refresh) setRefreshing(true)
    setErrorMessage(null)
    const generation = apiClient.getSessionGeneration()
    const current = () => mounted.current && requestId === loadEpoch.current && generation === apiClient.getSessionGeneration()
    const owner = user?.id ?? null
    if (dataOwnerRef.current !== owner) {
      dataOwnerRef.current = owner
      setCheckin(null); setPrescription(null); setPoints(null); setDataOwner(owner)
    }
    const section = <T,>(promise: Promise<T>, apply: (value: T) => void) => promise.then(value => {
      if (current()) apply(value)
      return value
    })
    const balanceRequest = ++pointsEpoch.current
    const [homeResult, checkinResult, prescriptionResult] = await Promise.allSettled([
      section(displayReadCache.read(dailyDisplayKey('home'), homeApi.get, 30_000, refresh), setSnapshot),
      section(displayReadCache.read(dailyDisplayKey('checkin'), checkinApi.status, 0, true), setCheckin),
      section(displayReadCache.read(dailyDisplayKey('prescription'), prescriptionApi.status, 0, true), setPrescription),
      section(displayReadCache.read(dailyDisplayKey('points'), pointsApi.today, 0, true), value => { if (balanceRequest === pointsEpoch.current) setPoints(value) }),
    ])
    if (!current()) return
    if (homeResult.status === 'rejected' && checkinResult.status === 'rejected' && prescriptionResult.status === 'rejected') {
      const firstError = [homeResult, checkinResult, prescriptionResult].find((result) => result.status === 'rejected')
      const reason = firstError && firstError.status === 'rejected' ? firstError.reason : null
      setErrorMessage(reason instanceof ApiError && reason.status === 401 ? '首页数据暂时无法读取，请稍后重试。' : getUserFacingErrorMessage(reason, '首页数据暂时无法加载'))
    }
    setRefreshing(false)
  }, [authReady, commitHeroSlides, status, user?.id])

  useEffect(() => {
    heroSlidesRef.current = heroSlides
  }, [heroSlides])

  useFocusEffect(useCallback(() => {
    if (canLoadAuthenticatedData(status, authReady)) void load()
  }, [authReady, load, status]))

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后即可查看首页。" /></Screen>

  const identity = resolveHomeIdentity(user)
  const accountMatches = dataOwner === (user?.id ?? null)
  const dailyCheckin = accountMatches ? checkin : null
  const dailyPrescription = accountMatches ? prescription : null
  const balance = accountMatches ? points?.currentBalance ?? dailyCheckin?.points ?? dailyPrescription?.totalPoints ?? null : null
  const labels = homeDailyStatusLabels(dailyCheckin, dailyPrescription)
  const publicStats = [
    { label: 'E院人数', value: formatNumber(snapshot?.memberCount ?? null), icon: 'M4 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M12 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4ZM17 4a3 3 0 0 1 0 6M18 15a4 4 0 0 1 3 4v2' },
    { label: '今日挂号', value: labels.checkin, route: '/checkin' as const, testID: 'home-today-checkin', icon: 'M7 4h10v3H7zM5 6H3v15h18V6h-2M7 14l3 3 7-7' },
    { label: '今日生日', value: formatNumber(snapshot?.todayBirthdays ?? null), icon: 'M3 20h18v-6H3zM6 14v-5h12v5M8 9V6m4 3V4m4 5V6M3 17c2 2 4 2 6 0 2 2 4 2 6 0 2 2 4 2 6 0' },
    { label: '今日处方', value: labels.prescription, route: '/daily-prescription' as const, testID: 'home-today-prescription', icon: 'M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5' },
  ]
  return <Screen edges={['top']}>
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
    >
      <View style={styles.header}>
        <AppHeader title="私家E院" subtitle="ECFC · 听见 Eason，也听见自己" horizontalPadding={0} actions={
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={theme.isDark ? '切换为浅色模式' : '切换为深色模式'}
              onPressIn={pressThemeButtonIn}
              onPressOut={pressThemeButtonOut}
              onPress={toggleTheme}
              style={({ pressed }) => [styles.headerActionButton, { opacity: pressed ? 0.74 : 1 }]}
              testID="home-theme-toggle"
            >
              <Animated.View style={[styles.themeIconSlot, themeButtonFeedbackStyle]}><ThemeToggleGlyph isDark={theme.isDark} color={theme.colors.textMuted} /></Animated.View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`打开${identity.nickname}的个人资料，${identity.uidLabel}`} accessibilityState={{ expanded: accountMenu }} onPress={() => setAccountMenu(true)} style={styles.headerAvatar} testID="home-profile-link">
              <Avatar uid={user?.uid} uri={identity.avatarUrl} label={identity.nickname} size={32} />
              <View style={styles.headerIdentityCopy}>
                <Text numberOfLines={1} style={[styles.headerNickname, { color: theme.colors.text }]} testID="home-user-nickname">{identity.nickname}</Text>
                <Text numberOfLines={1} style={[styles.headerUid, { color: theme.colors.textMuted }]} testID="home-user-uid">{identity.uidLabel}</Text>
              </View>
            </Pressable>
          </View>
        } />
      </View>

      <HomeHeroCarousel slides={heroSlides} fallbackSource={HOME_HERO_FALLBACK} onImageLoad={handleHeroImageLoad} onImageError={handleHeroImageError} />

      <View style={[styles.publicStats, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} testID="home-public-stats">
        {publicStats.map((item,index) => {
          const style = [styles.publicStat, index > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.border }]
          const content = <>
            <Svg accessibilityElementsHidden width={20} height={20} viewBox="0 0 24 24"><Path d={item.icon} fill="none" stroke={theme.colors.accent} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></Svg>
            <Text numberOfLines={1} style={[styles.publicStatLabel, { color: theme.colors.textMuted }]}>{item.label}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.publicStatValue, { color: theme.colors.text }]}>{item.value}</Text>
          </>
          return item.route ? <Pressable key={item.label} testID={item.testID} accessibilityRole="button" accessibilityLabel={item.label + ' ' + item.value} onPress={() => router.push(item.route!)} style={({pressed}) => [...style, {opacity:pressed?0.65:1}]}>{content}</Pressable> : <View key={item.label} accessibilityLabel={item.label + ' ' + item.value} style={style}>{content}</View>
        })}
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/points-history')} style={[styles.statusRow, { borderBottomColor: theme.colors.border }]} testID="home-status">
        <Text numberOfLines={1} style={[styles.statusText, { color: theme.colors.textMuted }]}>医保余额 <Text style={{ color: theme.colors.text }}>{balance === null ? '—' : formatNumber(balance)}</Text></Text>
        <Text numberOfLines={1} style={[styles.statusText, { color: theme.colors.textMuted }]}>今日 <Text style={{ color: theme.colors.text }}>{accountMatches && points ? `+${formatNumber(points.todayEarned)}` : '—'}</Text>　›</Text>
      </Pressable>

      <Pressable accessibilityRole="button" onPress={openEcenter} style={({ pressed }) => [styles.ecenterEntry, { borderBottomColor: theme.colors.border, opacity: pressed ? 0.68 : 1 }]} testID="home-ecenter-open">
        <View><Text style={[styles.ecenterTitle, { color: theme.colors.text }]}>E院中心</Text><Text style={[styles.ecenterSubtitle, { color: theme.colors.textMuted }]}>所有功能都在这里</Text></View><Text style={[styles.ecenterArrow, { color: theme.colors.accent }]}>›</Text>
      </Pressable>

      <View style={styles.discovery} testID="home-anywhere-door">
        <View style={styles.sectionHead}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>随便看看</Text><Text style={[styles.sectionMeta, { color: theme.colors.textMuted }]}>院里正在发生</Text></View>
        {snapshot?.anywhereDoor ? <Pressable accessibilityRole="button" accessibilityLabel="打开随意门最新动态" onPress={() => router.push({ pathname: '/anywhere-door/[postId]', params: { postId: snapshot.anywhereDoor!.id } })} style={[styles.discoveryStory, { borderLeftColor: theme.colors.accent }]}><Text style={[styles.discoveryEyebrow, { color: theme.colors.textMuted }]}>随意门 · 最新公开动态</Text><Text numberOfLines={2} style={[styles.discoveryTitle, { color: theme.colors.text }]}>{snapshot.anywhereDoor.title}</Text><Text style={[styles.discoveryMeta, { color: theme.colors.textMuted }]}>@{snapshot.anywhereDoor.authorUsername}</Text></Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="打开随意门" onPress={() => router.push('/anywhere-door')} style={styles.discoveryLink}><Text style={[styles.discoveryLinkText, { color: theme.colors.accent }]}>随意门　›</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/entertainment')} style={({ pressed }) => [styles.discoveryLink, { opacity: pressed ? 0.65 : 1 }]} testID="home-discovery-entertainment"><Text style={[styles.discoveryLinkText, { color: theme.colors.accent }]}>去娱乐天空逛逛　›</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/shun-master')} style={styles.discoveryLink}><Text style={[styles.discoveryLinkText, { color: theme.colors.accent }]}>顺大师　›</Text></Pressable>
      </View>

      {errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(true)} /> : null}
    </ScrollView>
    <Modal visible={accountMenu} transparent statusBarTranslucent animationType="fade" onRequestClose={() => setAccountMenu(false)}>
      <Pressable accessibilityLabel="关闭首页账号菜单" onPress={() => setAccountMenu(false)} style={[styles.accountScrim, { backgroundColor: theme.colors.modalScrim }]}>
        <Pressable onPress={event => event.stopPropagation()} style={[styles.accountMenu, { top: safeInsets.top + 52, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          {[
            { label: '个人主页', action: () => router.push('/profile') },
            { label: '编辑资料', action: () => router.push('/profile-edit') },
            { label: '切换账号', action: () => setAccountSwitcher(true) },
            { label: '设置', action: () => router.push('/profile-settings') },
          ].map((option,index) => <Pressable key={option.label} accessibilityRole="button" onPress={() => { setAccountMenu(false); option.action() }} style={[styles.accountMenuRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border }]}><Text style={{ color: theme.colors.text, fontWeight: '600' }}>{option.label}</Text></Pressable>)}
        </Pressable>
      </Pressable>
    </Modal>
    <AccountSwitcherSheet visible={accountSwitcher} onClose={() => setAccountSwitcher(false)} />
  </Screen>
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 16, paddingBottom: 36 },
  header: { paddingTop: 4, paddingBottom: 12 },
  headerActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2, flexShrink: 0 },
  headerActionButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  themeIconSlot: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  headerAvatar: { maxWidth: 116, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 1, gap: 5 },
  headerIdentityCopy: { flexShrink: 1, minWidth: 0, maxWidth: 79, justifyContent: 'center' },
  accountScrim: { flex: 1 },
  accountMenu: { position: 'absolute', right: 16, width: 148, borderWidth: 1, borderRadius: 8, overflow: 'hidden', elevation: 4 },
  accountMenuRow: { minHeight: 45, paddingHorizontal: 15, justifyContent: 'center' },
  headerNickname: { fontSize: 11, lineHeight: 15, fontWeight: '700' },
  headerUid: { fontSize: 10, lineHeight: 13, marginTop: 1 },
  publicStats: { flexDirection: 'row', marginTop: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingVertical: 10, alignItems: 'stretch' },
  publicStat: { flex: 1, minWidth: 0, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', gap: 4 },
  publicStatLabel: { fontSize: 10, lineHeight: 15, fontWeight: '500' },
  publicStatValue: { fontSize: 16, lineHeight: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sectionHead: { marginTop: 19, marginBottom: 9, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 18, fontWeight: '800' },
  sectionMeta: { fontSize: 11 },
  statusRow: { minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  statusText: { fontSize: 12 },
  ecenterEntry: { minHeight: 74, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  ecenterTitle: { fontSize: 16, fontWeight: '700' },
  ecenterSubtitle: { fontSize: 11, marginTop: 3 },
  ecenterArrow: { fontSize: 25, lineHeight: 27, paddingHorizontal: 7 },
  discovery: { marginTop: 2 },
  discoveryStory: { borderLeftWidth: 2, paddingLeft: 12, paddingVertical: 5 },
  discoveryEyebrow: { fontSize: 11 },
  discoveryTitle: { fontSize: 14, lineHeight: 20, fontWeight: '700', marginTop: 4 },
  discoveryMeta: { fontSize: 11, marginTop: 5 },
  discoveryLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  discoveryLinkText: { fontSize: 12, fontWeight: '700' },
  error: { alignItems: 'center', paddingVertical: 14 },
  errorText: { fontSize: 13, textAlign: 'center' },
  retry: { fontSize: 13, fontWeight: '700', marginTop: 7 },
})
