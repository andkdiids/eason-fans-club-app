import { Stack } from 'expo-router'
import { BeethovenProvider } from '@/src/features/beethoven/session'

export default function BeethovenLayout() {
  return (
    <BeethovenProvider>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: false }} />
    </BeethovenProvider>
  )
}
