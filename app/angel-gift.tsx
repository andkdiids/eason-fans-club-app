import { useAuth } from '@/src/auth/AuthProvider'
import { Stack } from 'expo-router'
import { AngelGiftScreen } from '@/src/components/AngelGiftScreen'

export default function AngelGiftRoute() {
  const { user, status } = useAuth()
  return (
    <>
      <Stack.Screen options={{ orientation: 'portrait' }} />
      <AngelGiftScreen key={JSON.stringify([status, user?.id])} />
    </>
  )
}
