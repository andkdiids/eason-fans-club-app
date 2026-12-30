import { SalonAuthGate } from '@/src/features/salon/shared-ui'
import { SalonEditorScreen } from '@/src/features/salon/editor'
export default function SalonUpload(){return <SalonAuthGate>{owner=> <SalonEditorScreen owner={owner}/>}</SalonAuthGate>}
