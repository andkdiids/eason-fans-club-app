import { memo,useEffect,useState } from 'react'
import { ActivityIndicator,FlatList,Image as FrameImage,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions } from 'react-native'
import { useLocalSearchParams,useRouter } from 'expo-router'
import { angelGiftRankingApi,type RankingArchive,type RankingBoard,type RankingKind,type RankingPeriod,type RankingProgress,type RankingRow,type RankingMine,type ArchiveRecord,type RankingFrame } from '@/src/api/angel-gift-ranking'
import { Screen } from '@/src/components/Screen'
import { Avatar } from '@/src/components/Avatar'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import { formatPublicUid } from '@/src/lib/user-identity'
import { getRankingColumns,firstPastRankingPeriod } from '@/src/lib/angel-gift-ranking-layout'

type Scope='current'|'past'|'history'|'archive'
const fmt=(n:number|null|undefined)=>n===null||n===undefined?'—':String(n)
const status=(complete:boolean|null|undefined)=>complete===true?'已集齊':complete===false?'未集齊':'—'
const progress=(value:RankingProgress|null|undefined)=>value?value.total===null?fmt(value.collected)+'枚已收藏':fmt(value.collected)+'/'+fmt(value.total):'—'
const date=(value:string|null)=>value?new Date(value).toLocaleDateString('zh-HK',{timeZone:'Asia/Shanghai'}):'—'
const dateTime=(value:string|null)=>value?new Date(value).toLocaleString('zh-HK',{timeZone:'Asia/Shanghai'}):'—'
const rankText=(mine:RankingMine|null)=>!mine?'暫未參與':mine.syncing?'紀錄同步中':mine.rank?'第 '+mine.rank+' 名':mine.referenceRank?'參考第 '+mine.referenceRank+' 名':mine.rankReason==='NOT_COMPLETE'?'尚未集齊':mine.rankReason==='HISTORICAL_INCOMPLETE'?'暫未上榜':mine.rankReason==='NOT_SETTLED'?'尚無已結算成績':mine.actualDraws===0||mine.rankReason==='NOT_PARTICIPATED'?'暫未參與':'暫未上榜'
function Label({children}:{children:React.ReactNode}){const theme=useAppTheme();return <Text style={[styles.label,{color:theme.colors.textMuted}]}>{children}</Text>}
function Value({children}:{children:React.ReactNode}){const theme=useAppTheme();return <Text style={[styles.value,{color:theme.colors.text}]}>{children}</Text>}
function Toggle({title,on,action,subtitle,period=false}:{title:string;on:boolean;action:()=>void;subtitle?:string;period?:boolean}){
 const theme=useAppTheme()
 return <Pressable accessibilityRole="button" accessibilityState={{selected:on}} onPress={action}
  style={[styles.toggle,period&&styles.periodToggle,{borderColor:on?theme.colors.accent:theme.colors.border,backgroundColor:on?theme.colors.accentSoft:theme.colors.surface}]}>
  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{color:on?theme.colors.accent:theme.colors.text,fontSize:subtitle?16:12,fontWeight:on?'700':'600'}}>{title}</Text>
  {subtitle?<Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.tabCaption,{color:theme.colors.textMuted}]}>{subtitle}</Text>:null}
 </Pressable>
}
function Metric({title,value}:{title:string;value:string}){return <View style={styles.metric}><Label>{title}</Label><Value>{value}</Value></View>}
function StatsGrid({items,columns=3,accent}:{items:{title:string;value:string}[];columns?:number;accent:string}){
 const theme=useAppTheme()
 const rows=Array.from({length:Math.ceil(items.length/columns)},(_,index)=>items.slice(index*columns,index*columns+columns))
 return <View style={[styles.statsGrid,{borderColor:theme.colors.border,backgroundColor:theme.colors.border}]}>
  {rows.map((row,index)=><View key={index} style={styles.statsRow}>
   {row.map(item=><View key={item.title} style={[styles.statCell,{backgroundColor:theme.colors.surface}]}>
    <Text style={[styles.statNumber,{color:accent}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{item.value}</Text>
    <Text style={[styles.statLabel,{color:theme.colors.textMuted}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{item.title}</Text>
   </View>)}
  </View>)}
 </View>
}
function Pager({page,total,size,onChange}:{page:number;total:number;size:number;onChange:(v:number)=>void}){const theme=useAppTheme();const pages=Math.max(1,Math.ceil(total/Math.max(size,1)));return pages>1?<View style={styles.pageRow}><Pressable disabled={page<=1} onPress={()=>onChange(page-1)} style={styles.pageButton}><Text style={{color:page<=1?theme.colors.textMuted:theme.colors.accent}}>上一頁</Text></Pressable><Label>{page}/{pages}</Label><Pressable disabled={page>=pages} onPress={()=>onChange(page+1)} style={styles.pageButton}><Text style={{color:page>=pages?theme.colors.textMuted:theme.colors.accent}}>下一頁</Text></Pressable></View>:null}
function ArchiveCard({item}:{item:ArchiveRecord}){const theme=useAppTheme(),[open,setOpen]=useState(false),cover=resolveMediaUrl(item.coverUrl);return <View style={[styles.card,{borderColor:theme.colors.border}]}><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(x=>!x)} style={styles.recordHead}>{cover?<FrameImage source={{uri:cover}} resizeMode="contain" style={{width:42,height:42,borderRadius:4}}/>:null}<View style={{flex:1}}><Text style={[styles.subtitle,{color:theme.colors.text}]} numberOfLines={2}>{item.title}</Text><Label>{date(item.startsAt)} 至 {date(item.endsAt)} · {item.sealed?'已封存':'未封存'}</Label></View><View style={{alignItems:'flex-end'}}><Value>{item.actualDraws} 次</Value><Label>{status(item.complete)} · {progress({collected:item.collected,total:item.total})}</Label></View></Pressable>{open?<View style={styles.details}>{[
 ['首次集齊',item.completionOrdinal===null?(item.complete===false?'未集齊':'—'):item.completionOrdinal+'次'],['幸災樂禍',fmt(item.fortuneRank)],['黑面',fmt(item.blackRank)],['掛號費消耗',fmt(item.cost)],['免費執藥',fmt(item.freeDraws)],['單抽',fmt(item.singles)],['五連抽',fmt(item.fives)],['十連抽',fmt(item.tens)],['集齊後額外執藥',fmt(item.extraDraws)],['不同勳章',fmt(item.distinctBadges)],['重複勳章',fmt(item.repeatedBadgeDraws)],['首次執藥',dateTime(item.firstDrawAt)],['最近執藥',dateTime(item.lastDrawAt)],['首次集齊時間',dateTime(item.completedAt)]
 ].map(([title,value])=><Metric key={title} title={title} value={value}/>)}{item.syncing?<Label>新紀錄正在同步</Label>:item.historicalActual?<Label>歷史統計：首次集齊次數無法核驗，依實際執藥次數計算。</Label>:null}</View>:null}</View>}

const RankAvatar=memo(function RankAvatar({person,frame,avatar,slot}:{person:RankingRow['user'];frame?:RankingFrame;avatar:number;slot:number}){
 const src=frame?resolveMediaUrl(frame.imageUrl):null
 const raw=frame?avatar/frame.avatarScale*frame.frameScale:avatar,size=Math.min(raw,slot),half=slot/2
 const left=frame?Math.max(0,Math.min(slot-size,half-size/2-size*frame.avatarOffsetX/100)):0,top=frame?Math.max(0,Math.min(slot-size,half-size/2-size*frame.avatarOffsetY/100)):0
 return <View style={{width:slot,height:slot,alignItems:'center',justifyContent:'center'}}><Avatar uri={person.avatarUrl} label={person.nickname} size={avatar}/>{src?<View pointerEvents="none" style={{position:'absolute',width:size,height:size,left,top}}><FrameImage accessible={false} source={{uri:src}} resizeMode="contain" style={{width:size,height:size}}/></View>:null}</View>
})
export default function RankingRoute(){
 const theme=useAppTheme(),router=useRouter(),params=useLocalSearchParams<{scope?:string;campaignId?:string}>(),{status:authStatus,user,sessionGeneration}=useAuth()
 const {width}=useWindowDimensions()
 const [scope,setScope]=useState<Scope>(params.scope==='archive'?'archive':'current'),[kind,setKind]=useState<RankingKind>('FORTUNE'),[campaignId,setCampaignId]=useState(params.campaignId??''),[periodState,setPeriodState]=useState<{owner:string;periods:RankingPeriod[]}|null>(null),[page,setPage]=useState(1),[refresh,setRefresh]=useState(0)
 const [state,setState]=useState<{key:string;board?:RankingBoard;archive?:RankingArchive;error?:string;catalogEmpty?:boolean}|null>(null)
 const [showRules,setShowRules]=useState(false)
 const [frameState,setFrameState]=useState<{key:string;frames:Record<string,RankingFrame>}|null>(null)
 const owner=authStatus==='authenticated'&&user?user.id+':'+sessionGeneration:''
 const periods=periodState?.owner===owner?periodState.periods:[]
 const key=owner+':'+scope+':'+kind+':'+campaignId+':'+page+':'+refresh
 useEffect(()=>{
  if(!owner)return
  let active=true
  // Entering from the archive must also load the public (server-filtered) periods.
  // A missing or failed catalog is not a verified empty list.
  if(scope==='past'&&!campaignId){
   void angelGiftRankingApi.board('period',kind,1).then(result=>{
    if(!active)return
    if(!result.periods)throw new Error('PERIOD_CATALOG_MISSING')
    setPeriodState({owner,periods:result.periods})
    const prior=firstPastRankingPeriod(result.periods)
    if(prior)setCampaignId(prior.id)
    else setState({key,catalogEmpty:true})
   }).catch(()=>{if(active)setState({key,error:'往期榜單暫時無法讀取，請點擊重試。'})})
   return ()=>{active=false}
  }
  const request=scope==='archive'?angelGiftRankingApi.archive(page).then(archive=>({archive})):angelGiftRankingApi.board(scope==='history'?'history':'period',kind,page,scope==='past'||scope==='current'?campaignId||undefined:undefined).then(board=>({board}))
  void request.then(result=>{if(!active)return;setState({key,...result});if('board'in result&&result.board.periods)setPeriodState({owner,periods:result.board.periods})}).catch(()=>{if(active)setState({key,error:'資料暫時無法讀取，請稍後重試。'})})
  return ()=>{active=false}
 },[owner,key,scope,kind,campaignId,page])
 const current=owner&&state?.key===key?state:null,board=current?.board,archive=current?.archive
 useEffect(()=>{if(!board||!owner)return;let active=true;const ids=[...new Set([...(board.my&&user?[user.uid]:[]),...board.rows.flatMap(row=>row.user.uid===null?[]:[row.user.uid])])];void Promise.all([angelGiftRankingApi.frames(ids.slice(0,100)),...(ids.length>100?[angelGiftRankingApi.frames(ids.slice(100))]:[])]).then(parts=>{if(active)setFrameState({key,frames:Object.assign({},...parts)})}).catch(()=>{});return()=>{active=false}},[board,owner,key,user])
 const frames=frameState?.key===key?frameState.frames:{}
 const changeScope=(s:Scope)=>{setScope(s);setPage(1);if(s==='current')setCampaignId(params.campaignId??'');if(s==='past'){const prior=firstPastRankingPeriod(periods);setCampaignId(prior?.id??'')}}
 const title=scope==='archive'?'我的執藥檔案':'執藥風雲榜'
 const accent=kind==='FORTUNE'?(theme.isDark?'#e4c17b':'#896423'):(theme.isDark?'#aebbc4':'#54626d')
 const columns=getRankingColumns(width,scope==='history')
 const fixedRow={paddingHorizontal:columns.padding,gap:columns.gap}
 const boardStats=board?[
  ...(scope==='history'?[]:[
   {title:'本期執藥',value:fmt(board.stats.periodDraws)},
   {title:'本期參與',value:fmt(board.stats.periodParticipants)},
   {title:board.stats.periodOwnedComplete===undefined?'已集齊':'目前集齊',value:fmt(board.stats.periodOwnedComplete??board.stats.periodComplete)}
  ]),
  {title:'歷史執藥',value:fmt(board.stats.lifetimeDraws)},
  {title:'歷史參與',value:fmt(board.stats.lifetimeParticipants)}
 ]:[]
 const header=<View style={styles.headContent}><View style={styles.tabs}>{([['current','本期榜單'],['past','往期榜單'],['history','歷史總榜'],['archive','我的檔案']] as [Scope,string][]).map(([s,label])=><Toggle key={s} title={label} on={scope===s} action={()=>changeScope(s)}/>)}</View>
 {scope!=='archive'?<View style={styles.tabs}><Toggle title="幸災樂禍" subtitle="最少執藥次數集齊" on={kind==='FORTUNE'} action={()=>{setKind('FORTUNE');setPage(1)}}/><Toggle title="黑面" subtitle="最多執藥次數" on={kind==='BLACK'} action={()=>{setKind('BLACK');setPage(1)}}/></View>:null}
 {scope==='past'?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.periods}>{periods.filter(p=>p.status==='ENDED'||p.sealed).map(p=><Toggle period key={p.id} title={p.title+' · '+date(p.startsAt)} on={(board?.current?.id??campaignId)===p.id} action={()=>{setCampaignId(p.id);setPage(1)}}/>)}</ScrollView>:null}
 {board?<>{board.current?<View style={styles.periodHead}><Text numberOfLines={1} style={[styles.periodTitle,{color:theme.colors.text}]}>{board.current.title}</Text><Label>{board.current.status==='SCHEDULED'?'尚未開始':board.current.sealed?'已封存':'進行中'}</Label><Text numberOfLines={1} style={[styles.periodDate,{color:theme.colors.textMuted}]}>{date(board.current.startsAt)} – {date(board.current.endsAt)}</Text></View>:null}
 <StatsGrid items={boardStats} columns={scope==='history'?2:3} accent={accent}/>
 {scope==='history'?<Pressable accessibilityRole="button" accessibilityState={{expanded:showRules}} onPress={()=>setShowRules(x=>!x)} style={styles.ruleLink}><Label>{showRules?'−':'+'} 排名規則</Label>{showRules?<Label>{kind==='FORTUNE'?'先比較集齊期數，再比較累計有效執藥次數，較少者在前。':'按累計有效執藥次數降序，較多者在前。'} 集齊後額外執藥不計；歷史無精確首次集齊資料時按實際次數計。</Label>:null}</Pressable>:null}
 {board.reference&&board.rows.length?<Text style={[styles.reference,{color:theme.colors.textMuted}]}>{board.referenceUnsettled?'尚未結算 · 參考排名':scope==='history'?'歷史參考排名':'按現有收藏及有效執藥次數參考排列'}</Text>:null}
 </>:null}
 {archive?<><View style={[styles.archiveHero,{borderColor:theme.colors.border,backgroundColor:theme.colors.surface}]}><Label>歷史累計執藥次數</Label><Text style={[styles.heroCount,{color:accent}]}>{fmt(archive.lifetimeDraws)} <Text style={styles.heroUnit}>次</Text></Text></View>
 <StatsGrid accent={accent} items={[
 {title:'本期執藥',value:fmt(archive.currentDraws)},{title:'歷史參與',value:fmt(archive.participated)},{title:'歷史集齊',value:fmt(archive.completed)},{title:'最快集齊',value:archive.fastest===null?'未集齊':fmt(archive.fastest)+'次'},{title:'累計消耗',value:fmt(archive.lifetimeCost)}
 ]}/>
 {archive.syncing?<Label>記錄同步中，已確認流水仍保留。</Label>:null}</>:null}
 {!current&&owner?<ActivityIndicator color={theme.colors.accent}/>:null}{scope==='past'&&current?.catalogEmpty?<Label>暫無往期榜單</Label>:null}{!owner?<Label>請登入後查看。</Label>:null}{current?.error?<Pressable accessibilityRole="button" onPress={()=>setRefresh(x=>x+1)}><Label>{current.error} 點擊重試</Label></Pressable>:null}
 </View>
 const footer=board?<Pager page={page} total={board.total} size={board.pageSize} onChange={setPage}/>: archive?<><View style={[styles.card,{borderColor:theme.colors.border}]}><Value>歷期執藥趨勢</Value>{archive.records.map(r=><View style={{marginVertical:5}} key={r.id}><Label>{r.title} · {r.actualDraws} 次{r.completionOrdinal!==null?' · 首次集齊 '+r.completionOrdinal+' 次':''}</Label><View style={{height:5,borderRadius:3,backgroundColor:accent,width:(Math.max(3,100*r.actualDraws/Math.max(1,...archive.records.map(x=>x.actualDraws)))+'%') as `${number}%`}}/></View>)}</View><Pager page={page} total={archive.total} size={archive.pageSize} onChange={setPage}/></>:null
 const renderRankingRow=(item:Omit<RankingRow,'rank'>&{rank:number|null},own=false,reference=Boolean(board?.reference))=>{
  const history=scope==='history'
  const count=fmt(history?item.validDraws:item.score)
  const progressLabel=history?(kind==='FORTUNE'?fmt(item.listed)+' / '+fmt(item.participated)+' 期':fmt(item.participated)+' 期'):item.progress?progress(item.progress):'未公開'
  const detailLabel=history?(reference?'參考':item.historicalActualPeriods?'含歷史統計':''):item.progress?.basis==='OWNERSHIP'?(item.progress.ownedComplete===true?'已集齊 · 參考':item.progress.ownedComplete===false?'未集齊 · 參考':'現有收藏'):item.complete!=null?status(item.complete):''
  return <Pressable testID={own?'angel-ranking-own-row':'angel-ranking-row'} accessibilityRole="button" disabled={item.user.uid===null}
   onPress={()=>item.user.uid!==null&&router.push({pathname:'/user/[uid]',params:{uid:formatPublicUid(item.user.uid)}})}
   accessibilityLabel={own?'我的排名':undefined}
   style={[styles.rankRow,fixedRow,{borderBottomColor:theme.colors.border,backgroundColor:own?theme.colors.accentSoft:theme.colors.surface}]}>
   <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={[styles.rank,{width:columns.rank,color:accent,fontSize:item.rank!==null&&item.rank<=3?16:13}]}>{fmt(item.rank)}</Text>
   <View style={[styles.identity,{gap:columns.gap}]}>
    <RankAvatar person={item.user} frame={item.user.uid===null?undefined:frames[String(item.user.uid)]} avatar={columns.avatar} slot={columns.slot}/>
    <View style={styles.identityText}>
     <Text numberOfLines={1} style={[styles.rowName,{color:theme.colors.text}]}>{item.user.nickname}</Text>
     {own?<Text numberOfLines={1} style={[styles.rowMeta,{color:theme.colors.textMuted}]}>我的排名{board?.my?.rank?'':' · '+rankText(board?.my??null)}</Text>:null}
    </View>
   </View>
   <View style={[styles.scoreCell,{width:columns.score}]}>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={[styles.rowCount,{color:theme.colors.text}]}>{count} 次</Text>
    {(history?item.historicalActualPeriods:item.historicalActual)?<Text numberOfLines={1} style={[styles.rowMeta,{color:theme.colors.textMuted}]}>歷史統計</Text>:null}
   </View>
   <View style={[styles.progressCell,{width:columns.progress}]}>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.rowProgress,{color:theme.colors.text}]}>{progressLabel}</Text>
    {detailLabel?<Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.rowMeta,{color:theme.colors.textMuted}]}>{detailLabel}</Text>:null}
   </View>
  </Pressable>
 }
 const tableHeader=board?<View testID="angel-ranking-table-head" style={[styles.tableHead,fixedRow,{backgroundColor:theme.colors.surface,borderBottomColor:theme.colors.border}]}>
  <Text style={[styles.columnLabel,{width:columns.rank,color:theme.colors.textMuted,textAlign:'center'}]}>{board.reference?'參考':'排名'}</Text>
  <Text style={[styles.columnLabel,{flex:1,color:theme.colors.textMuted}]}>院友</Text>
  <Text style={[styles.columnLabel,{width:columns.score,color:theme.colors.textMuted,textAlign:'center'}]}>{scope==='history'?'有效執藥':'執藥次數'}</Text>
  <Text style={[styles.columnLabel,{width:columns.progress,color:theme.colors.textMuted,textAlign:'center'}]}>{scope==='history'?(kind==='FORTUNE'?'集齊 / 參與':'歷史參與'):'收藏進度'}</Text>
 </View>:null
 const renderRow=({item}:{item:RankingRow})=>renderRankingRow(item)
 const ownRow=board?.my&&user?renderRankingRow({...board.my,user:board.my.user?.uid===user.uid?board.my.user:{uid:user.uid,nickname:user.nickname,avatarUrl:user.avatarUrl},rank:board.my.rank??board.my.referenceRank??null,score:board.my.score??(board.my.referenceRank?board.my.actualDraws:undefined)},true,Boolean(board.reference||board.my.referenceRank&&!board.my.rank)):null
 return <Screen><View style={[styles.top,{borderBottomColor:theme.colors.border}]}><Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={()=>router.back()} style={styles.pageButton}><Text style={{color:theme.colors.text,fontSize:28}}>‹</Text></Pressable><Text style={[styles.title,{color:theme.colors.text}]}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="刷新" onPress={()=>setRefresh(x=>x+1)} style={styles.pageButton}><Text style={{color:theme.colors.accent,fontSize:22}}>↻</Text></Pressable></View>{scope==='archive'?<FlatList key="archive" data={archive?.records??[]} keyExtractor={item=>item.id} renderItem={({item})=><ArchiveCard item={item}/>} ListHeaderComponent={header} ListFooterComponent={footer} contentContainerStyle={styles.content}/>:<FlatList key="board" data={board?.rows??[]} keyExtractor={(item,index)=>(item.user.uid??'deleted')+':'+index} renderItem={renderRow} ListHeaderComponent={<>{header}{tableHeader}{ownRow}</>} ListFooterComponent={footer} contentContainerStyle={styles.content} ListEmptyComponent={board?<Label>{board.total>0?'本頁沒有紀錄':'尚未有實際參與紀錄'}</Label>:null} initialNumToRender={10} maxToRenderPerBatch={10}/>}</Screen>
}
const styles=StyleSheet.create({
 top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:StyleSheet.hairlineWidth,paddingHorizontal:6},
 title:{fontWeight:'700',fontSize:19},
 content:{padding:8,gap:5},
 headContent:{gap:6},
 tabs:{flexDirection:'row',gap:5},
 toggle:{flexGrow:1,flexBasis:0,borderWidth:1,borderRadius:5,minHeight:38,paddingHorizontal:3,paddingVertical:5,alignItems:'center',justifyContent:'center',gap:1},
 periodToggle:{flexGrow:0,flexBasis:'auto',paddingHorizontal:8},
 tabCaption:{fontSize:10,lineHeight:13},
 periods:{gap:5},
 subtitle:{fontWeight:'600',fontSize:13},
 label:{fontSize:11,lineHeight:15},
 value:{fontSize:15,fontWeight:'700',fontVariant:['tabular-nums']},
 periodHead:{flexDirection:'row',flexWrap:'wrap',gap:3,alignItems:'center',justifyContent:'space-between',paddingHorizontal:3,paddingVertical:3},
 periodTitle:{fontSize:14,fontWeight:'700',flexShrink:1},
 periodDate:{fontSize:11,width:'100%'},
 statLabel:{fontSize:10,lineHeight:13},
 statNumber:{fontSize:16,lineHeight:20,fontWeight:'700',fontVariant:['tabular-nums']},
 statsGrid:{gap:1,borderWidth:1,borderRadius:6,overflow:'hidden'},
 statsRow:{flexDirection:'row',gap:1},
 statCell:{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',paddingVertical:6,paddingHorizontal:3,gap:2},
 ruleLink:{paddingHorizontal:3,paddingVertical:2},
 reference:{fontSize:11,lineHeight:15,paddingHorizontal:3},
 archiveHero:{borderWidth:1,borderRadius:6,alignItems:'center',padding:9,gap:1},
 heroCount:{fontSize:31,fontWeight:'800',fontVariant:['tabular-nums']},
 heroUnit:{fontSize:12,fontWeight:'600'},
 details:{flexDirection:'row',flexWrap:'wrap',gap:5},
 metric:{flexBasis:'30%',flexGrow:1,minWidth:0,padding:3},
 card:{borderWidth:1,borderRadius:6,padding:8,gap:6},
 recordHead:{flexDirection:'row',alignItems:'center',gap:6},
 tableHead:{flexDirection:'row',alignItems:'center',minHeight:30,borderBottomWidth:StyleSheet.hairlineWidth,paddingVertical:4},
 columnLabel:{fontSize:10,lineHeight:13,fontWeight:'600'},
 rankRow:{flexDirection:'row',alignItems:'center',minHeight:50,paddingVertical:3,borderBottomWidth:StyleSheet.hairlineWidth},
 rank:{textAlign:'center',fontWeight:'700',fontVariant:['tabular-nums']},
 identity:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center'},
 identityText:{flex:1,minWidth:0,gap:1},
 rowName:{fontSize:13,fontWeight:'600',lineHeight:17},
 rowCount:{fontSize:13,fontWeight:'700',fontVariant:['tabular-nums'],lineHeight:17},
 rowMeta:{fontSize:10,lineHeight:13},
 rowProgress:{fontSize:12,fontWeight:'600',fontVariant:['tabular-nums'],lineHeight:15},
 scoreCell:{alignItems:'center',justifyContent:'center',gap:1},
 progressCell:{alignItems:'center',justifyContent:'center',gap:1},
 pageRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 pageButton:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}
})
