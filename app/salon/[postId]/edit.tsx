import { useLocalSearchParams } from 'expo-router'
import { SalonAuthGate } from '@/src/features/salon/shared-ui'
import { SalonEditorScreen } from '@/src/features/salon/editor'
import { salonId } from '@/src/features/salon/contracts'
import { Screen } from '@/src/components/Screen'
import { ErrorView } from '@/src/components/ErrorView'
export default function SalonEdit(){const {postId}=useLocalSearchParams<{postId:string}>();if(!salonId(postId))return <Screen><ErrorView message="作品标识无效"/></Screen>;return <SalonAuthGate>{owner=> <SalonEditorScreen key={postId} owner={owner} id={postId}/>}</SalonAuthGate>}
