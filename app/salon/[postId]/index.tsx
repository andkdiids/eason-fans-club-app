import { useLocalSearchParams } from 'expo-router'
import { SalonAuthGate } from '@/src/features/salon/shared-ui'
import { SalonDetailScreen } from '@/src/features/salon/detail'
import { salonId } from '@/src/features/salon/contracts'
import { Screen } from '@/src/components/Screen'
import { ErrorView } from '@/src/components/ErrorView'
export default function SalonDetail(){const {postId}=useLocalSearchParams<{postId:string}>();if(!salonId(postId))return <Screen><ErrorView message="作品标识无效"/></Screen>;return <SalonAuthGate>{owner=> <SalonDetailScreen key={postId} id={postId} owner={owner}/>}</SalonAuthGate>}
