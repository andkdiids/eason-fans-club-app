import { Stack } from 'expo-router'
import { useAppTheme } from '@/src/theme'

export default function EntertainmentLayout() {
  const theme = useAppTheme()
  return <Stack screenOptions={{ headerStyle: { backgroundColor: theme.colors.surface }, headerTintColor: theme.colors.text, contentStyle: { backgroundColor: theme.colors.background } }}>
    <Stack.Screen name="index" options={{ title: '娱乐天空' }} />
    <Stack.Screen name="listen/index" options={{ title: '听听' }} />
    <Stack.Screen name="listen/play" options={{ title: '听听进行中', gestureEnabled: false }} />
    <Stack.Screen name="listen/mistakes" options={{ title: '忘记歌词' }} />
    <Stack.Screen name="rankings" options={{ title: '排行榜' }} />
  </Stack>
}
