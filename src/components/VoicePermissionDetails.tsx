import {useEffect,useState} from 'react'
import {Pressable,StyleSheet,Text,View} from 'react-native'
import {useRouter} from 'expo-router'
import type {VoicePermission} from '@/src/api/voice-comments'
import {useAppTheme} from '@/src/theme'

const beijingDate=(value:string|null)=>value?new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})+'（北京時間）':'—'

export function VoicePermissionDetails({permission,alwaysOpen=false}:{permission:VoicePermission;alwaysOpen?:boolean}){
 const theme=useAppTheme(),router=useRouter(),[expanded,setExpanded]=useState(false)
 const p=permission,open=expanded||alwaysOpen,[now,setNow]=useState(()=>Date.now())
 useEffect(()=>{if(!p.penalty?.endsAt)return;const timer=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(timer)},[p.penalty?.endsAt])
 const muted={color:theme.colors.textMuted,fontSize:12}
 if(p.globallyBlocked)return <Text style={{color:theme.colors.danger,fontWeight:'700'}}>目前帳號不能發送語音。</Text>
 if(p.penalty?.active){const penalty=p.penalty,remaining=penalty.endsAt?Math.max(0,Math.ceil((Date.parse(penalty.endsAt)-now)/3600000)):null
  return <View style={styles.details}><Text style={{color:theme.colors.danger,fontWeight:'700'}}>{penalty.permanent?'語音權限已永久停用':'語音權限已暫停'}</Text><Text style={muted}>累計確認違規 {penalty.effectiveViolationCount} 次</Text>{penalty.reason?<Text style={muted}>原因：{penalty.reason}</Text>:null}<Text style={muted}>開始：{beijingDate(penalty.startsAt)}</Text>{penalty.permanent?<Text style={muted}>如有異議，可透過現有反饋渠道聯繫醫務部。</Text>:<Text style={muted}>結束：{beijingDate(penalty.endsAt)}{remaining!==null?' · 尚餘 '+remaining+' 小時':''}</Text>}<Pressable style={styles.action} onPress={()=>router.push('/feedback-and-updates')}><Text style={{color:theme.colors.accent,fontSize:12}}>聯繫醫務部</Text></Pressable></View>
 }
 return <View style={styles.details}>{!alwaysOpen?<Pressable accessibilityRole="button" onPress={()=>setExpanded(v=>!v)} style={styles.action}><Text style={{color:theme.colors.accent,fontSize:12}}>語音成長權限：{p.seconds}秒 {open?'▴':'▾'}</Text></Pressable>:<Text style={{color:theme.colors.text,fontWeight:'700'}}>語音成長權限</Text>}
 {p.syncing||p.historyEvidence==='EXEMPTION_UNVERIFIED'?<Text style={muted}>{p.syncing?'正在重新核算真實活躍資格。':'歷史故障日證據不足，等待醫務部確認。'}</Text>:null}
 {open?<><Text style={muted}>目前 {p.seconds} 秒 · 歷史最高 {p.historicalMaxSeconds} 秒 · 長期資格 {p.longQualificationSeconds} 秒{p.adminExempt?' · 管理員':''}</Text>{p.stages.map(stage=><Text key={stage.seconds} style={muted}>{stage.seconds}秒：註冊 {p.registeredDays}/{stage.registrationDays}天 · 歷史最長掛號 {p.historicalLongestCheckin}/{stage.checkinDays}天{stage.seconds>15?' · 每日任務 '+(p.taskStreakExact?'':'至少')+p.dailyTaskStreak+'/'+p.firstAdvancedDays+'天':''}</Text>)}</>:null}
 {p.unrepairedDays>0&&p.recoveryRequired>0?<View style={styles.details}><Text style={{color:theme.colors.text,fontWeight:'700'}}>語音權限恢復</Text><Text style={muted}>中斷 {p.unrepairedDays} 天 · 恢復進度 {p.recoveryProgress}/{p.recoveryRequired} 天</Text><Text style={muted}>再連續完成 {p.recoveryRemaining} 天每日任務，即可恢復高級語音權限。</Text><Pressable style={styles.action} onPress={()=>router.push({pathname:'/(tabs)/active-syndrome',params:{voiceRecovery:String(Date.now())}})}><Text style={{color:theme.colors.accent,fontSize:12}}>前往今天只做一件事</Text></Pressable></View>:null}
 </View>
}
const styles=StyleSheet.create({details:{gap:4},action:{minHeight:34,justifyContent:'center'}})
