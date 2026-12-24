import { Stack } from 'expo-router'
import { AngelGiftScreen } from '@/src/components/AngelGiftScreen'

export default function AngelGiftRoute() {
  return <><Stack.Screen options={{ orientation: 'all' }} /><AngelGiftScreen /></>
}
