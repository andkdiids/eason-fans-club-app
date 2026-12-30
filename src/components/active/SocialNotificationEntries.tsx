import { useCallback,useState } from 'react'
import { Pressable,StyleSheet,Text,View } from 'react-native'
import { useFocusEffect,useRouter } from 'expo-router'
import { apiClient } from '@/src/api/client'
import { notificationsApi,type NativeNotificationScope } from '@/src/api/notifications'
import { phase4Api } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
const items=[{scope:'like',label:'点赞',icon:'♡'},{scope:'follow',label:'关注',icon:'＋'},{scope:'reply',label:'评论',icon:'▤'}] as const
export function SocialNotificationEntries({active}:{active:boolean}){const {user,status,sessionGeneration}=useAuth();return status==='authenticated'&&user?<Entries key={`${user.id}:${sessionGeneration}`} active={active}/>:null}
function Entries({active}:{active:boolean}){
 const {colors}=useAppTheme(),router=useRouter();const [counts,setCounts]=useState<Partial<Record<NativeNotificationScope,number>>>({});const [requests,setRequests]=useState<number|null>(null)
 useFocusEffect(useCallback(()=>{if(!active)return;let alive=true;const generation=apiClient.getSessionGeneration();const current=()=>alive&&generation===apiClient.getSessionGeneration();
  void Promise.allSettled(items.map(item=>notificationsApi.unreadCount(item.scope))).then(results=>{if(current())setCounts(prior=>{const next={...prior};results.forEach((result,i)=>{if(result.status==='fulfilled'&&Number.isSafeInteger(result.value.count)&&result.value.count>=0)next[items[i].scope]=result.value.count;else delete next[items[i].scope]});return next})})
  void phase4Api.receivedRequests().then(data=>{if(current())setRequests(data.requests.filter(r=>r.status==='PENDING').length)}).catch(()=>{if(current())setRequests(null)})
  return()=>{alive=false}
 },[active]))
 return <View testID="social-notification-entries" style={styles.root}><View style={styles.row}>{items.map(item=><Pressable key={item.scope} accessibilityRole="button" accessibilityLabel={item.label} testID={'social-entry-'+item.scope} onPress={()=>router.push({pathname:'/social-notifications',params:{scope:item.scope}} as never)} style={[styles.entry,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.icon,{color:colors.accent}]}>{item.icon}</Text><Text style={{color:colors.text,fontWeight:'600',fontSize:13}}>{item.label}</Text>{(counts[item.scope]??0)>0?<View style={[styles.badge,{backgroundColor:colors.accent}]}><Text style={{color:colors.surface,fontSize:10,fontWeight:'700'}}>{counts[item.scope]!>99?'99+':counts[item.scope]}</Text></View>:null}</Pressable>)}</View>{requests!==null&&requests>0?<Pressable accessibilityRole="button" onPress={()=>router.push('/friend-requests')} style={[styles.request,{borderColor:colors.border}]}><Text style={{color:colors.accent}}>新的朋友 · {requests}</Text></Pressable>:null}</View>
}
const styles=StyleSheet.create({root:{paddingHorizontal:12,paddingTop:8,paddingBottom:6,gap:5},row:{flexDirection:'row',gap:7},entry:{flex:1,minHeight:58,borderWidth:StyleSheet.hairlineWidth,borderRadius:8,alignItems:'center',justifyContent:'center',gap:2},icon:{fontSize:21,lineHeight:25,fontWeight:'600'},badge:{position:'absolute',top:4,right:6,minWidth:16,paddingHorizontal:4,minHeight:16,borderRadius:9,alignItems:'center',justifyContent:'center'},request:{minHeight:36,borderBottomWidth:StyleSheet.hairlineWidth,alignItems:'center',justifyContent:'center'}})
