import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { FullProfileView } from '@/src/components/FullProfileV7View'
import { Screen } from '@/src/components/Screen'

export default function ProfileScreen() {
  const { status, user } = useAuth()

  if (status !== 'authenticated' || !user) {
    return <Screen><ErrorView title="需要登录" message="登录后即可查看个人资料。" /></Screen>
  }

  return <FullProfileView uid={user.uid} />
}
