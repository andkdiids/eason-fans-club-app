import { SalonAuthGate } from '@/src/features/salon/shared-ui'
import { SalonFeedScreen } from '@/src/features/salon/feed'
export default function SalonScreen(){return <SalonAuthGate>{()=> <SalonFeedScreen/>}</SalonAuthGate>}
