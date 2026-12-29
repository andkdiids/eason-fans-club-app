import { useEffect,useState } from 'react'
import { Pressable,StyleSheet,Text,View } from 'react-native'
import { useRouter } from 'expo-router'
import { angelGiftRankingApi } from '@/src/api/angel-gift-ranking'
import { rankingEntryView,type RankingEntryResult } from '@/src/lib/angel-gift-ranking-entry'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'

export function RankingEntries({campaignId,currentDraws,blocked=false}:{campaignId:string;currentDraws?:number;blocked?:boolean}){
 const theme=useAppTheme(),router=useRouter(),{user,status,sessionGeneration}=useAuth()
 const key=status==='authenticated'&&user?user.id+':'+sessionGeneration+':'+campaignId:''
 const [result,setResult]=useState<RankingEntryResult|null>(null)
 useEffect(()=>{
  if(!key)return
  let active=true
  void angelGiftRankingApi.summary(campaignId).then(counts=>{if(active)setResult(counts?{key,state:"ready",counts}:{key,state:"disabled"})}).catch(()=>{if(active)setResult({key,state:"error"})})
  return ()=>{active=false}
 },[campaignId,key,currentDraws])
 const view=rankingEntryView(key,result)
 if(!view.visible)return null
 const background=theme.isDark?'#31271e':'#f7ead7',border=theme.isDark?'#776348':'#d6bc91',ink=theme.isDark?'#f1d6b0':'#58402a'
 return <View style={styles.row}>
  <Pressable accessibilityRole="button" disabled={blocked} onPress={()=>router.push({pathname:'/angel-gift/ranking',params:{campaignId}})} style={[styles.entry,{backgroundColor:background,borderColor:border,opacity:blocked ? 0.6 : 1}]}><Text style={[styles.title,{color:ink}]}>執藥風雲榜</Text><Text numberOfLines={1} style={[styles.sub,{color:ink}]}>幸災樂禍 · 黑面</Text></Pressable>
  <Pressable accessibilityRole="button" disabled={blocked} onPress={()=>router.push({pathname:'/angel-gift/ranking',params:{scope:'archive'}})} style={[styles.entry,{backgroundColor:background,borderColor:border,opacity:blocked ? 0.6 : 1}]}><Text style={[styles.title,{color:ink}]}>我的執藥檔案</Text><Text numberOfLines={1} style={[styles.sub,{color:ink}]}>{view.subtitle}</Text></Pressable>
 </View>
}
const styles=StyleSheet.create({row:{flexDirection:'row',gap:8,marginVertical:8},entry:{flex:1,minWidth:0,borderWidth:1,borderRadius:8,paddingHorizontal:10,paddingVertical:8},title:{fontSize:15,fontWeight:'700'},sub:{fontSize:11,marginTop:3}})
