import { useLocalSearchParams } from 'expo-router'
import { ErrorView } from '@/src/components/ErrorView'
import { FullProfileView } from '@/src/components/FullProfileV7View'
import { Screen } from '@/src/components/Screen'

export default function UserProfileScreen() {
  const { uid } = useLocalSearchParams<{ uid: string }>()
  const numericUid = Number(uid)
  if (!Number.isSafeInteger(numericUid) || numericUid <= 0) return <Screen><ErrorView title="用户不存在" message="用户标识无效。" /></Screen>
  return <FullProfileView uid={numericUid} showBack />
}
