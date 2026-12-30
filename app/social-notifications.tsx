import { useLocalSearchParams } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { ErrorView } from '@/src/components/ErrorView'
import { NotificationFeed } from './(tabs)/notifications'
export default function SocialNotifications(){const {scope}=useLocalSearchParams<{scope?:string}>(),{status,user,sessionGeneration}=useAuth();if(status!=='authenticated'||!user)return <Screen><ErrorView message="登录后查看互动通知"/></Screen>;if(scope!=='like'&&scope!=='follow'&&scope!=='reply')return <Screen><ErrorView message="通知分区不存在"/></Screen>;return <NotificationFeed key={`${user.id}:${sessionGeneration}:${scope}`} scope={scope}/>}
