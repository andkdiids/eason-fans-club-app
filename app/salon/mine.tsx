import { SalonAuthGate } from '@/src/features/salon/shared-ui'
import { SalonMineScreen } from '@/src/features/salon/feed'
export default function SalonMine(){return <SalonAuthGate>{owner=> <SalonMineScreen owner={owner}/>}</SalonAuthGate>}
