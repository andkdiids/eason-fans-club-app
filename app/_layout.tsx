import { Stack, useRouter, useSegments } from 'expo-router'
import { useEffect } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from '@/src/auth/AuthProvider'
import { BetaAccessProvider, useBetaAccess } from '@/src/beta/BetaAccessProvider'
import { BetaGateScreen } from '@/src/beta/BetaGateScreen'
import { LoadingView } from '@/src/components/LoadingView'
import { useAppTheme } from '@/src/theme'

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

function RootNavigator() {
  const theme = useAppTheme()
  const { status } = useAuth()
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
