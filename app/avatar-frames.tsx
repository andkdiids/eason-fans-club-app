import { useLocalSearchParams } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { AvatarFramesAccount } from '@/src/components/AvatarFramesAccount'
import { MarketStore } from '@/src/components/MarketStore'
export default function AvatarFramesScreen(){const {user,sessionGeneration}=useAuth(),{market}=useLocalSearchParams<{market?:string}>(),marketOnly=market==='1';if(marketOnly)return <MarketStore initialIndex={1}/>;return user?<AvatarFramesAccount key={`${user.id}:${sessionGeneration}`} user={user} marketOnly={false}/>:null}
