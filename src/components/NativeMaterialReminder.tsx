import * as Crypto from 'expo-crypto'
import {useRouter,useSegments} from 'expo-router'
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {AppState,Image,Modal,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native'
import {useAuth} from '@/src/auth/AuthProvider'
import {apiClient} from '@/src/api/client'
import {materialReminderApi,canDisplayReminder,type ClaimedReminder,type ReminderIdentity} from '@/src/api/material-reminders'
import {isNativeReminderSafeRoute,nativePopupBlocked,useNativePopupBlocked} from '@/src/lib/native-popup-priority'
import {resolveMediaUrl} from '@/src/lib/media-url'
import {useAppTheme} from '@/src/theme'

type Batch={nonce:string;cards:ClaimedReminder[]}
const beijingDay=(s:string)=>new Date(Date.parse(s)+8*3600000).toISOString().slice(0,10)
const beijing=(s:string)=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(s))

export function NativeMaterialReminder({ready}:{ready:boolean}){
 const router=useRouter(),segments=useSegments(),theme=useAppTheme(),{user,status,isAddingAccount,sessionGeneration}=useAuth()
 const blocked=useNativePopupBlocked(),{width,height}=useWindowDimensions()
 const [batch,setBatch]=useState<Batch|null>(null),[active,setActive]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(false),[serverDate,setServerDate]=useState(''),[foreground,setForeground]=useState(AppState.currentState==='active')
 const latest=useRef<Batch|null>(null),alive=useRef(false),session=useRef(apiClient.getSessionGeneration()),allowed=useRef(false),shownModal=useRef(false),posted=useRef(new Set<string>()),presented=useRef(new Set<string>()),inflight=useRef(new Map<string,Promise<void>>()),lastShown=useRef(new Map<string,number>()),wake=useRef<()=>void>(()=>{}),pendingClose=useRef<Batch|null>(null),pendingClaim=useRef<{nonce:string;candidates:ReminderIdentity[]}|null>(null),actionLock=useRef(false),scroll=useRef<ScrollView>(null)
 const routeSafe=isNativeReminderSafeRoute(segments),safe=ready&&routeSafe&&status==='authenticated'&&Boolean(user?.id)&&!isAddingAccount&&!blocked&&foreground
 const visible=safe&&Boolean(batch?.cards.length),cardWidth=Math.min(386,Math.max(240,width-38))
 useLayoutEffect(()=>{allowed.current=safe},[safe])
 const current=useCallback(()=>alive.current&&session.current===apiClient.getSessionGeneration(),[])
 const mayShow=useCallback(()=>current()&&allowed.current&&AppState.currentState==='active'&&!nativePopupBlocked(),[current])
 const update=useCallback((next:Batch|null)=>{if(!current())return;latest.current=next;setBatch(next);if(!next){shownModal.current=false;setActive(0)}},[current])
 useEffect(()=>{const sub=AppState.addEventListener('change',v=>setForeground(v==='active'));return()=>sub.remove()},[])
 useEffect(()=>{
  alive.current=true;session.current=apiClient.getSessionGeneration()
  let timer:ReturnType<typeof setTimeout>|undefined,running=false,retired=false,disabled=false
  const schedule=(delay:number)=>{clearTimeout(timer);if(!retired&&!disabled&&current())timer=setTimeout(()=>void tick(),delay)}
  async function tick(){
   if(running||retired||disabled||!current())return
   if(AppState.currentState!=='active'){schedule(30000);return}
   running=true;let delay=30000
   try{
    if(actionLock.current){delay=5000;return}
    if(pendingClose.current){
     const b=pendingClose.current;await Promise.all(b.cards.map(card=>inflight.current.get(card.exposureId)));if(!current())return;await materialReminderApi.dismiss(b.nonce,b.cards.map(x=>x.exposureId));if(current()&&pendingClose.current===b)pendingClose.current=null;delay=5000;return
    }
    const existing=latest.current
    if(existing){
     const result=await materialReminderApi.status(existing.cards.map(x=>x.exposureId))
     if(!current()||latest.current!==existing||actionLock.current)return
     setServerDate(beijingDay(result.serverNow))
     if(!result.enabled){update(null);disabled=true;return}
     const valid=existing.cards.flatMap(old=>{const next=result.items.find(i=>i.exposureId===old.exposureId)?.card;return next&&(canDisplayReminder(next)||presented.current.has(next.exposureId))?[next]:[]})
     update(valid.length?{nonce:existing.nonce,cards:valid}:null);delay=mayShow()?5000:15000;return
    }
    if(!mayShow()){delay=10000;return}
    if(!pendingClaim.current){
     const result=await materialReminderApi.list()
     if(!current())return
     setServerDate(beijingDay(result.serverNow))
     if(!result.enabled){disabled=true;return}
     if(result.nextCheckAt)delay=Math.min(30000,Math.max(4000,Date.parse(result.nextCheckAt)-Date.parse(result.serverNow)))
     if(!result.candidates.length||!mayShow())return
     pendingClaim.current={nonce:Crypto.randomUUID(),candidates:result.candidates.map(({materialId,activityKey,redemptionDate})=>({materialId,activityKey,redemptionDate}))}
    }
    const attempt=pendingClaim.current
    const claimed=await materialReminderApi.claim(attempt.nonce,attempt.candidates)
    if(!current())return
    setServerDate(beijingDay(claimed.serverNow))
    if(!claimed.enabled){disabled=true;return}
    if(claimed.cards.length){
     const result=await materialReminderApi.status(claimed.cards.map(x=>x.exposureId))
     if(!current())return
     setServerDate(beijingDay(result.serverNow))
     const cards=result.items.flatMap(i=>i.card&&canDisplayReminder(i.card)?[i.card]:[])
     if(cards.length){setActive(0);setError(false);update({nonce:attempt.nonce,cards});delay=5000}
    }
    pendingClaim.current=null
   }catch{delay=15000}
   finally{running=false;schedule(delay)}
  }
  wake.current=()=>{if(!running)schedule(200)}
  schedule(1800)
  return()=>{retired=true;alive.current=false;clearTimeout(timer);wake.current=()=>{};pendingClaim.current=null;pendingClose.current=null}
 },[sessionGeneration,current,mayShow,update])
 useEffect(()=>{if(safe)wake.current();else shownModal.current=false},[safe])
 useEffect(()=>{if(batch&&active>=batch.cards.length){const next=Math.max(0,batch.cards.length-1);setActive(next);scroll.current?.scrollTo({x:next*cardWidth,animated:false})}},[active,batch,cardWidth])
 const markShown=useCallback((b:Batch,index:number)=>{
  const card=b.cards[index];if(!card||!shownModal.current||!mayShow()||posted.current.has(card.exposureId)||inflight.current.has(card.exposureId))return
  const id=card.exposureId;if(Date.now()-(lastShown.current.get(id)??0)<1500)return
  lastShown.current.set(id,Date.now());presented.current.add(id)
  const attempt=materialReminderApi.shown(b.nonce,id).then(()=>{if(current())posted.current.add(id)}).catch(()=>{}).finally(()=>{inflight.current.delete(id)})
  inflight.current.set(id,attempt)
 },[mayShow,current])
 useEffect(()=>{if(visible&&batch&&shownModal.current)markShown(batch,active)},[batch,active,visible,markShown])
 const dismiss=useCallback(()=>{const existing=latest.current;if(!existing||actionLock.current)return;pendingClose.current=existing;update(null);setError(false);wake.current()},[update])
 const click=async(card:ClaimedReminder)=>{
  const existing=latest.current;if(!existing||actionLock.current||!mayShow()||!canDisplayReminder(card))return
  actionLock.current=true;setBusy(true);setError(false)
  try{const target=await materialReminderApi.click(existing.nonce,card);if(!current()||!mayShow()||latest.current?.nonce!==existing.nonce||!latest.current.cards.some(item=>item.exposureId===card.exposureId))return
   pendingClose.current=existing;update(null)
   router.push({pathname:'/material-redemptions/[materialId]',params:{materialId:target.materialId,reminder:target.reminder}})
  }catch{if(current())setError(true)}
  finally{actionLock.current=false;if(current()){setBusy(false);wake.current()}}
 }
 if(!visible||!batch)return null
 return <Modal visible transparent animationType="fade" onRequestClose={dismiss} onShow={()=>{shownModal.current=true;markShown(batch,active)}}>
  <View style={styles.backdrop}><View accessibilityViewIsModal style={[styles.panel,{width:cardWidth,backgroundColor:theme.colors.surface,maxHeight:height-60}]}><View style={styles.header}><Text style={{color:theme.colors.text,fontSize:17,fontWeight:'700'}}>还有什么可以送给你</Text><Pressable disabled={busy} accessibilityLabel="关闭兑换提醒" onPress={dismiss} style={styles.button}><Text style={{color:theme.colors.textMuted,fontSize:22}}>×</Text></Pressable></View>
  {batch.cards.length>1?<Text style={{color:theme.colors.textMuted,fontSize:12,textAlign:'center'}}>{batch.cards.every(card=>card.redemptionDate===serverDate)?'今日有':'有'} {batch.cards.length} 款物料开放兑换</Text>:null}
  <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={e=>{const x=e.nativeEvent.contentOffset.x;const index=Math.max(0,Math.min(batch.cards.length-1,Math.round(x/cardWidth)));setActive(index);if(Math.abs(x-index*cardWidth)<=cardWidth*.25)markShown(batch,index)}} scrollEventThrottle={100}>
   {batch.cards.map((card,index)=><View key={card.exposureId} style={[styles.card,{width:cardWidth}]} accessibilityElementsHidden={active!==index} importantForAccessibility={active===index?'auto':'no-hide-descendants'}>
    {card.imageUrl&&Math.abs(index-active)<=1?<Image accessibilityLabel={card.title} source={{uri:resolveMediaUrl(card.imageUrl)||undefined}} resizeMode="contain" style={{width:'100%',height:Math.min(236,height*.3)}}/>:null}
    <Text style={{color:theme.colors.accent,fontSize:12,fontWeight:'600'}}>{card.state==='SOLD_OUT'?'本期物料已兑完':card.state==='ACTIVE'?'现已开放兑换':card.state==='UPCOMING'?(card.redemptionDate===serverDate?'今日开放兑换':'即将开放兑换'):'兑换已结束'}</Text>
    <Text style={{color:theme.colors.text,fontSize:17,fontWeight:'700'}}>{card.title}</Text>
    {card.description?<ScrollView style={{maxHeight:68}}><Text style={{color:theme.colors.textMuted,fontSize:13}}>{card.description}</Text></ScrollView>:null}
    <Text style={{color:theme.colors.textMuted,fontSize:12}}>北京时间 {beijing(card.exchangeStartAt)}</Text>
    <Pressable accessibilityRole="button" disabled={busy||!canDisplayReminder(card)} onPress={()=>void click(card)} style={[styles.primary,{backgroundColor:theme.colors.accent,opacity:busy||!canDisplayReminder(card) ? .5 : 1}]}><Text style={{color:'#fff',fontWeight:'700'}}>{card.state==='ACTIVE'?'立即兑换':card.state==='UPCOMING'?'查看兑换详情':card.state==='SOLD_OUT'?'已兑完':'已结束'}</Text></Pressable>
   </View>)}
  </ScrollView>
  {batch.cards.length>1?<View style={styles.pagination}><Pressable disabled={active===0} accessibilityLabel="上一款物料" onPress={()=>scroll.current?.scrollTo({x:(active-1)*cardWidth,animated:true})} style={styles.button}><Text style={{color:theme.colors.text}}>‹</Text></Pressable><Text style={{color:theme.colors.textMuted}}>{active+1}/{batch.cards.length}</Text><Pressable disabled={active===batch.cards.length-1} accessibilityLabel="下一款物料" onPress={()=>scroll.current?.scrollTo({x:(active+1)*cardWidth,animated:true})} style={styles.button}><Text style={{color:theme.colors.text}}>›</Text></Pressable></View>:null}
  {error?<Text style={{fontSize:12,color:theme.colors.danger,textAlign:'center'}}>网络或物料状态有变化，请稍后重试。</Text>:null}
  <Pressable disabled={busy} onPress={dismiss} style={styles.button}><Text style={{color:theme.colors.textMuted,fontSize:12}}>今日不再提醒</Text></Pressable>
  </View></View>
 </Modal>
}
const styles=StyleSheet.create({backdrop:{flex:1,backgroundColor:'#0007',alignItems:'center',justifyContent:'center',padding:10},panel:{borderRadius:10,overflow:'hidden',paddingVertical:8},header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:14},card:{padding:14,gap:6},button:{minHeight:38,minWidth:36,alignItems:'center',justifyContent:'center'},primary:{minHeight:44,borderRadius:5,alignItems:'center',justifyContent:'center',marginTop:4},pagination:{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:20}})
