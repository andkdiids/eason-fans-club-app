import { NativeMaterialReminder } from '@/src/components/NativeMaterialReminder'
import { Stack, useRouter, useSegments } from 'expo-router'
import { useReducedMotion } from 'react-native-reanimated'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from '@/src/auth/AuthProvider'
import { BetaAccessProvider, useBetaAccess } from '@/src/beta/BetaAccessProvider'
import { BetaGateScreen } from '@/src/beta/BetaGateScreen'
import { isAuthRestoring, shouldRedirectToLogin } from '@/src/auth/lifecycle'
import { BrandedLaunchScreen } from '@/src/components/BrandedLaunchScreen'
import { ErrorView } from '@/src/components/ErrorView'
import { TransientLoadNoticeProvider } from '@/src/components/TransientLoadNotice'
import { LoadingView } from '@/src/components/LoadingView'
import { RootOverlayPortalProvider } from '@/src/components/RootOverlayPortal'
import { Screen } from '@/src/components/Screen'
import { ThemePreferenceProvider, useAppTheme } from '@/src/theme'
import { hydrateGlobalHomeHeroCache } from '@/src/lib/home-hero-storage'
import { UpdateProvider } from '@/src/features/app-update/UpdateProvider'
import { GlobalShareCardProvider } from '@/src/components/GlobalShareCardProvider'
import { EasMusicPlayerProvider } from '@/src/features/easmusic/EasMusicPlayer'
import { PushNotificationRoot } from '@/src/features/push-notifications/PushNotificationRoot'
import { DirectMessageProvider } from '@/src/features/direct-messages/DirectMessageProvider'
import { LocalMusicScreen } from '@/src/features/easmusic/MusicLibraryScreen'
import { AnywhereDoorProvider } from '@/src/components/anywhere-door/DoorProvider'

void SplashScreen.preventAutoHideAsync().catch(() => undefined)

function NavigationGuard() {
  const router = useRouter()
  const segments = useSegments()
  const { status, authReady, isAddingAccount } = useAuth()
  const inAuthGroup = segments[0] === '(auth)'

  useEffect(() => {
    if (!authReady || isAuthRestoring(status) || status === 'network-error' || isAddingAccount) return
    if (status === 'authenticated' && inAuthGroup) {
      router.replace('/(tabs)')
      return
    }
    if (shouldRedirectToLogin(status) && !inAuthGroup) router.replace('/(auth)/login')
  }, [authReady, inAuthGroup, isAddingAccount, router, status])

  return null
}

function RootNavigator({ onBootstrapReady, homeHeroCacheReady, popupReady }: { onBootstrapReady: () => void; homeHeroCacheReady: boolean; popupReady:boolean }) {
  const theme = useAppTheme()
  const reduceMotion = useReducedMotion()
  const { status, authReady, errorMessage, retryRestore, sessionGeneration } = useAuth()
  const [offlineMusic, setOfflineMusic] = useState(false)

  useEffect(() => {
    if (authReady && !isAuthRestoring(status) && homeHeroCacheReady) onBootstrapReady()
  }, [authReady, homeHeroCacheReady, onBootstrapReady, status])

  if (!authReady || isAuthRestoring(status)) return <LoadingView label="正在恢复登录状态…" />
  if (!homeHeroCacheReady) return <LoadingView label="正在准备首页展示…" />
  if (status === 'network-error') {
    if (offlineMusic) return <LocalMusicScreen onClose={() => setOfflineMusic(false)} />
    return <Screen><ErrorView global title="登录状态暂时无法恢复" message={errorMessage || '暂时无法连接认证服务，请稍后重试。'} onRetry={() => void retryRestore()} /><Pressable accessibilityRole="button" onPress={() => setOfflineMusic(true)} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', margin: 16 }}><Text style={{ color: theme.colors.accent }}>离线播放本地音乐</Text></Pressable></Screen>
  }

  return (
    <>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <NavigationGuard />
      <Stack key={sessionGeneration} screenOptions={{ headerShown: false, animation: reduceMotion ? 'none' : 'default', contentStyle: { backgroundColor: theme.colors.background } }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="post/[postId]" />
        <Stack.Screen name="topic/[topicId]" />
        <Stack.Screen name="create-post" />
        <Stack.Screen name="drafts" />
        <Stack.Screen name="search" />
        <Stack.Screen name="user/[uid]" />
        <Stack.Screen name="contacts" />
        <Stack.Screen name="friend-requests" />
        <Stack.Screen name="messages/index" />
        <Stack.Screen name="messages/[conversationId]" />
        <Stack.Screen name="checkin" />
        <Stack.Screen name="angel-gift" />
        <Stack.Screen name="checkin-history" />
        <Stack.Screen name="prescription-history" />
        <Stack.Screen name="points-history" />
        <Stack.Screen name="badges" />
        <Stack.Screen name="avatar-frames" />
        <Stack.Screen name="avatar-frame-editor" />
        <Stack.Screen name="creator-revenue" />
        <Stack.Screen name="badges/[badgeId]" />
        <Stack.Screen name="badge-series/[seriesId]" />
        <Stack.Screen name="profile-history" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
        <Stack.Screen name="profile-settings" />
        <Stack.Screen name="notification-settings" />
        <Stack.Screen name="feedback-and-updates" />
        <Stack.Screen name="admin" />
        <Stack.Screen name="admin/activity-scanner" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="profile-privacy" />
        <Stack.Screen name="scanner" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
      </Stack>
      <NativeMaterialReminder key={sessionGeneration} ready={authReady && homeHeroCacheReady && popupReady} />
    </>
  )
}

function AccountScopedApp({ onBootstrapReady, homeHeroCacheReady, popupReady }: { onBootstrapReady: () => void; homeHeroCacheReady: boolean; popupReady:boolean }) {
  const { sessionGeneration } = useAuth()
  return (
    <GlobalShareCardProvider key={`share-${sessionGeneration}`}>
      <EasMusicPlayerProvider key={`music-${sessionGeneration}`}>
        <RootOverlayPortalProvider key={`overlay-${sessionGeneration}`}>
          <DirectMessageProvider key={`messages-${sessionGeneration}`}>
            <AnywhereDoorProvider>
            <PushNotificationRoot />
            <TransientLoadNoticeProvider key={`load-notice-${sessionGeneration}`}><RootNavigator onBootstrapReady={onBootstrapReady} homeHeroCacheReady={homeHeroCacheReady} popupReady={popupReady} /></TransientLoadNoticeProvider>
            </AnywhereDoorProvider>
          </DirectMessageProvider>
        </RootOverlayPortalProvider>
      </EasMusicPlayerProvider>
    </GlobalShareCardProvider>
  )
}

function BetaAwareRoot({ onBootstrapReady, homeHeroCacheReady, popupReady }: { onBootstrapReady: () => void; homeHeroCacheReady: boolean; popupReady:boolean }) {
  const { status } = useBetaAccess()

  useEffect(() => {
    if (status !== 'booting' && status !== 'valid' && status !== 'bypassed') onBootstrapReady()
  }, [onBootstrapReady, status])

  if (status === 'booting') return <LoadingView label="正在检查 Android 内测资格…" />
  if (status !== 'valid' && status !== 'bypassed') return <BetaGateScreen />
  return (
    <AuthProvider>
      <AccountScopedApp onBootstrapReady={onBootstrapReady} homeHeroCacheReady={homeHeroCacheReady} popupReady={popupReady} />
    </AuthProvider>
  )
}

export default function RootLayout() {
  const [bootstrapReady, setBootstrapReady] = useState(false)
  const [homeHeroCacheReady, setHomeHeroCacheReady] = useState(false)
  const [launchHidden, setLaunchHidden] = useState(false)
  const nativeSplashHidden = useRef(false)
  const authBootstrapReady = useRef(false)
  const markBootstrapReady = useCallback(() => {
    authBootstrapReady.current = true
    if (homeHeroCacheReady) setBootstrapReady(true)
  }, [homeHeroCacheReady])
  const hideBrandedLaunch = useCallback(() => setLaunchHidden(true), [])

  useEffect(() => {
    let active = true
    void hydrateGlobalHomeHeroCache().finally(() => {
      if (!active) return
      setHomeHeroCacheReady(true)
      if (authBootstrapReady.current) setBootstrapReady(true)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (nativeSplashHidden.current) return
      nativeSplashHidden.current = true
      void SplashScreen.hideAsync().catch(() => undefined)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemePreferenceProvider>
        <SafeAreaProvider>
            <UpdateProvider>
            <BetaAccessProvider>
              <View style={styles.root}>
                <BetaAwareRoot onBootstrapReady={markBootstrapReady} homeHeroCacheReady={homeHeroCacheReady} popupReady={launchHidden} />
                {!launchHidden ? <BrandedLaunchScreen bootstrapReady={bootstrapReady} onHidden={hideBrandedLaunch} /> : null}
              </View>
            </BetaAccessProvider>
            </UpdateProvider>
        </SafeAreaProvider>
      </ThemePreferenceProvider>
    </GestureHandlerRootView>
  )
}

const styles = {
  root: { flex: 1 },
} as const
