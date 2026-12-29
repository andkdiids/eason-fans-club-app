import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { getCreatorRevenue, type CreatorRevenue } from '@/src/api/creator-revenue'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

type Tab='summary'|'products'|'entries'|'settlements'
const tabs:{id:Tab;label:string}[]=[{id:'summary',label:'總覽'},{id:'products',label:'作品'},{id:'entries',label:'收入'},{id:'settlements',label:'結算'}]
const date=(value:string)=>new Date(Date.parse(value)+8*3600000).toISOString().slice(0,10)
const display=(value:string)=>value.replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'')
const shift=(value:string,diff:number)=>{const [y,m]=value.split('-').map(Number);return new Date(Date.UTC(y,m-1+diff,1)).toISOString().slice(0,7)}
const currentMonth=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,7)
export default function CreatorRevenueScreen(){const auth=useAuth();return auth.user?<CreatorRevenueAccount key={auth.user.id+':'+auth.sessionGeneration}/>:null}
function CreatorRevenueAccount(){
  const router=useRouter(),{colors}=useAppTheme()
  const [tab,setTab]=useState<Tab>('summary'),[month,setMonth]=useState<string|null>(null),[page,setPage]=useState(1),[productPage,setProductPage]=useState(1),[settlementPage,setSettlementPage]=useState(1),[epoch,setEpoch]=useState(0)
  const [data,setData]=useState<CreatorRevenue|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('')
  const sequence=useRef(0)
  useEffect(()=>{const generation=apiClient.getSessionGeneration(),id=++sequence.current;let mounted=true;setLoading(true);setData(null);setError('')
    const current=()=>mounted&&sequence.current===id&&generation===apiClient.getSessionGeneration()
    void getCreatorRevenue({...(month?{month}:{}),page,productPage,settlementPage}).then(result=>{if(current())setData(result)}).catch(e=>{if(current())setError(getUserFacingErrorMessage(e,'收益資料暫時無法讀取'))}).finally(()=>{if(current())setLoading(false)})
    return()=>{mounted=false}
  },[month,page,productPage,settlementPage,epoch])
  const action=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={fn} style={[styles.action,{borderColor:colors.border,opacity:disabled?.35:1}]}><Text style={{fontSize:13,color:colors.accent,fontWeight:'600'}}>{label}</Text></Pressable>
  const label=(text:string)=><Text style={{fontSize:12,color:colors.textMuted}}>{text}</Text>
  const changeMonth=(diff:number)=>{setPage(1);setProductPage(1);setSettlementPage(1);setMonth(shift(data?.month??month??currentMonth(),diff))}
  const tile=(name:string,value:string)=><View style={[styles.tile,{backgroundColor:colors.surface,borderColor:colors.border}]}>{label(name)}<Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:20,color:colors.text,fontWeight:'700'}}>{display(value)}</Text></View>
  const line=(name:string,value:string)=><View style={styles.row}>{label(name)}<Text style={{color:colors.text,fontWeight:'600'}}>{display(value)}</Text></View>
  const pager=(n:number,total:number,size:number,change:(n:number)=>void)=>total>size?<View style={styles.pager}>{action('上一頁',()=>change(n-1),n<=1)}{label(n+' / '+Math.ceil(total/size))}{action('下一頁',()=>change(n+1),n*size>=total)}</View>:null
  return <Screen><View style={[styles.header,{borderBottomColor:colors.border}]}>{action('‹',()=>router.back())}<Text style={{flex:1,textAlign:'center',fontWeight:'700',fontSize:16,color:colors.text}}>我的收益</Text><View style={{width:44}}/></View>
    <View style={styles.month}>{action('‹',()=>changeMonth(-1),loading)}<Text style={{color:colors.text,fontWeight:'700'}}>{data?.month??month??currentMonth()}</Text>{action('›',()=>changeMonth(1),loading||(data?.month??month??currentMonth())>=currentMonth())}</View>
    <View style={[styles.tabs,{borderBottomColor:colors.border}]}>{tabs.map(t=><Pressable accessibilityRole="tab" accessibilityState={{selected:t.id===tab}} key={t.id} style={[styles.tab,t.id===tab&&{borderBottomWidth:2,borderBottomColor:colors.accent}]} onPress={()=>setTab(t.id)}><Text style={{fontSize:13,fontWeight:'700',color:t.id===tab?colors.accent:colors.textMuted}}>{t.label}</Text></Pressable>)}</View>
    {loading?<ActivityIndicator color={colors.accent} style={{margin:24}}/>:error?<View style={{padding:16,gap:12}}>{label(error)}{action('重試',()=>setEpoch(n=>n+1))}</View>:data?<ScrollView contentContainerStyle={{padding:12,gap:8}}>
      {tab==='summary'?<><View style={styles.grid}>{tile('本月實際到帳',data.actual.monthPaid)}{tile('本月有效佣金',data.summary.effective)}{tile('本週待結算',data.summary.thisWeekPending)}{tile('累計到帳',data.summary.lifetimePaid)}</View>
      <View style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}>{line('本月佣金到帳',data.actual.monthCommissionPaid)}{line('本月固定獎勵',String(data.actual.monthSalaryPaid))}{line('月度上限',data.summary.cap)}{line('剩餘額度',data.summary.remaining)}{line('超出上限',data.summary.excluded)}{line('累計待結算',data.summary.totalPending)}{line('上架作品',String(data.summary.listedCount))}{line('有效作品',String(data.actual.validWorks))}{line('週固定獎勵',data.actual.weeklySalaryActive?String(data.actual.weeklySalaryTierPoints):'尚未啟用')}{data.actual.weeklySalaryActive&&data.actual.nextPayoutAt?line('下次結算',date(data.actual.nextPayoutAt)):null}</View>
      {data.actual.salaryRows.map(s=><View key={s.id} style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}>{line(date(s.weekStart)+' 週固定獎勵',s.paid?String(s.paidPoints):'未到帳')}{line('有效作品',String(s.eligibleProjectCount))}{line('超出上限',String(s.excludedPoints))}</View>)}</>:null}
      {tab==='products'?<>{data.products.length?data.products.map(s=><View key={s.id} style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={{fontWeight:'700',color:colors.text}}>{s.name}</Text>{line(s.listed?'已上架':'未上架','本月 '+s.monthExchanges+' 筆')}{line('本月佣金',s.monthCommission)}{line('累計佣金',s.lifetimeCommission)}{line('售出 / 續期',s.sales+' / '+s.renewals)}</View>):label('暫無作品')}{pager(productPage,data.productCount,data.productPageSize,setProductPage)}</>:null}
      {tab==='entries'?<>{data.entries.length?data.entries.map(s=><View key={s.id} style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={{fontWeight:'700',color:colors.text}}>{s.name}</Text>{line(date(s.earnedAt)+' · '+(s.renewal?'續期':'兌換')+' '+s.durationDays+'天',s.status==='SETTLED'?'已結算':'待結算')}{line('有效佣金',s.effective)}{line('超出上限',s.excluded)}</View>):label('暫無收入記錄')}{pager(page,data.count,data.pageSize,setPage)}</>:null}
      {tab==='settlements'?<>{data.settlements.length?data.settlements.map(s=><View key={s.id} style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}>{line(date(s.weekStart)+' 至 '+date(s.weekEnd),s.status==='COMPLETED'?'已完成':s.status==='FAILED'?'等待重試':'待結算')}{line('有效佣金',s.effective)}{line('到帳掛號費',String(s.paid))}{line('結轉',s.carryAfter)}</View>):label('暫無結算記錄')}{pager(settlementPage,data.settlementCount,30,setSettlementPage)}</>:null}
    </ScrollView>:null}</Screen>
}
const styles=StyleSheet.create({header:{height:52,flexDirection:'row',alignItems:'center',paddingHorizontal:8,borderBottomWidth:StyleSheet.hairlineWidth},action:{minHeight:40,minWidth:44,paddingHorizontal:10,alignItems:'center',justifyContent:'center',borderWidth:StyleSheet.hairlineWidth,borderRadius:6},month:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:12,paddingVertical:6},tabs:{flexDirection:'row',borderBottomWidth:StyleSheet.hairlineWidth},tab:{flex:1,alignItems:'center',justifyContent:'center',height:42},grid:{flexDirection:'row',flexWrap:'wrap',gap:8},tile:{width:'48.7%',minHeight:70,padding:10,gap:5,borderRadius:8,borderWidth:StyleSheet.hairlineWidth},panel:{padding:10,gap:7,borderRadius:8,borderWidth:StyleSheet.hairlineWidth},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},pager:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}})