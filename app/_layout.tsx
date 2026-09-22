import { Stack, useRouter, useSegments } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from '@/src/auth/AuthProvider'
import { BetaAccessProvider, useBetaAccess } from '@/src/beta/BetaAccessProvider'
import { BetaGateScreen } from '@/src/beta/BetaGateScreen'
import { BrandedLaunchScreen } from '@/src/components/BrandedLaunchScreen'
import { LoadingView } from '@/src/components/LoadingView'
import { useAppTheme } from '@/src/theme'

void SplashScreen.preventAutoHideAsync().catch(() => undefined)

function NavigationGuard() {
  const router = useRouter()
  const segments = useSegments()
  const { status } = useAuth()
  const inAuthGroup = segments[0] === '(auth)'

  useEffect(() => {
    if (status === 'booting') return
    if (status === 'authenticated' && inAuthGroup) {
      router.replace('/(tabs)')
      return
    }
    if (status !== 'authenticated' && !inAuthGroup) router.replace('/(auth)/login')
  }, [inAuthGroup, router, status])

  return null
}

function RootNavigator({ onBootstrapReady }: { onBootstrapReady: () => void }) {
  const theme = useAppTheme()
  const { status } = useAuth()

  useEffect(() => {
    if (status !== 'booting') onBootstrapReady()
  }, [onBootstrapReady, status])

  if (status === 'booting') return <LoadingView />

  return (
    <>
      <NavigationGuard />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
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
        <Stack.Screen name="checkin" />
        <Stack.Screen name="checkin-history" />
        <Stack.Screen name="prescription-history" />
        <Stack.Screen name="points-history" />
        <Stack.Screen name="badges" />
        <Stack.Screen name="badges/[badgeId]" />
        <Stack.Screen name="badge-series/[seriesId]" />
      </Stack>
    </>
  )
}

function BetaAwareRoot({ onBootstrapReady }: { onBootstrapReady: () => void }) {
  const { status } = useBetaAccess()

  useEffect(() => {
    if (status !== 'booting' && status !== 'valid' && status !== 'bypassed') onBootstrapReady()
  }, [onBootstrapReady, status])

  if (status === 'booting') return <LoadingView label="正在检查 Android 内测资格…" />
  if (status !== 'valid' && status !== 'bypassed') return <BetaGateScreen />
  return (
    <AuthProvider>
      <RootNavigator onBootstrapReady={onBootstrapReady} />
    </AuthProvider>
  )
}

export default function RootLayout() {
  const [bootstrapReady, setBootstrapReady] = useState(false)
  const [launchHidden, setLaunchHidden] = useState(false)
  const nativeSplashHidden = useRef(false)
  const markBootstrapReady = useCallback(() => setBootstrapReady(true), [])
  const hideBrandedLaunch = useCallback(() => setLaunchHidden(true), [])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (nativeSplashHidden.current) return
      nativeSplashHidden.current = true
      void SplashScreen.hideAsync().catch(() => undefined)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <SafeAreaProvider>
      <BetaAccessProvider>
        <View style={styles.root}>
          <BetaAwareRoot onBootstrapReady={markBootstrapReady} />
          {!launchHidden ? <BrandedLaunchScreen bootstrapReady={bootstrapReady} onHidden={hideBrandedLaunch} /> : null}
        </View>
      </BetaAccessProvider>
    </SafeAreaProvider>
  )
}

const styles = {
  root: { flex: 1 },
} as const
