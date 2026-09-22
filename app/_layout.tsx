import { Stack, useRouter, useSegments } from 'expo-router'
import { useEffect } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from '@/src/auth/AuthProvider'
import { BetaAccessProvider, useBetaAccess } from '@/src/beta/BetaAccessProvider'
import { BetaGateScreen } from '@/src/beta/BetaGateScreen'
import { isAuthRestoring, shouldRedirectToLogin } from '@/src/auth/lifecycle'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import { ActiveSyndromeOverlay } from '@/src/components/ActiveSyndromeOverlay'
import { growthApi } from '@/src/api/growth'
import { useAppTheme } from '@/src/theme'

function NavigationGuard() {
  const router = useRouter()
  const segments = useSegments()
  const { status, authReady } = useAuth()
  const inAuthGroup = segments[0] === '(auth)'

  useEffect(() => {
    if (!authReady || isAuthRestoring(status) || status === 'network-error') return
    if (status === 'authenticated' && inAuthGroup) {
      router.replace('/(tabs)')
      return
    }
    if (shouldRedirectToLogin(status) && !inAuthGroup) router.replace('/(auth)/login')
  }, [authReady, inAuthGroup, router, status])

  return null
}

function RootNavigator() {
  const theme = useAppTheme()
  const { status, authReady, errorMessage, retryRestore } = useAuth()
  if (!authReady || isAuthRestoring(status)) return <LoadingView label="正在恢复登录状态…" />
  if (status === 'network-error') {
    return <Screen><ErrorView title="登录状态暂时无法恢复" message={errorMessage || '暂时无法连接认证服务，请稍后重试。'} onRetry={() => void retryRestore()} /></Screen>
  }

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
      {status === 'authenticated' ? <ActiveSyndromeOverlay dataSource={growthApi} /> : null}
    </>
  )
}

function BetaAwareRoot() {
  const { status } = useBetaAccess()
  if (status === 'booting') return <LoadingView label="正在检查 Android 内测资格…" />
  if (status !== 'valid' && status !== 'bypassed') return <BetaGateScreen />
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  )
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <BetaAccessProvider>
        <BetaAwareRoot />
      </BetaAccessProvider>
    </SafeAreaProvider>
  )
}
