import { Stack } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { BeethovenProvider } from '@/src/features/beethoven/session'
export default function BeethovenLayout(){const {user,sessionGeneration,status}=useAuth();const ownerId=status==='authenticated'?user?.id??null:null;return <BeethovenProvider key={`${ownerId}:${sessionGeneration}`} ownerId={ownerId}><Stack screenOptions={{headerShown:false,animation:'slide_from_right',gestureEnabled:false}}/></BeethovenProvider>}
