import { useCallback,useEffect,useMemo,useRef,useState } from 'react'
import { ActivityIndicator,Alert,FlatList,Pressable,StyleSheet,Text,View,useWindowDimensions } from 'react-native'
import { useFocusEffect,useRouter } from 'expo-router'
import { salonApi } from '@/src/api/salon'
import { Avatar } from '@/src/components/Avatar'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'
import { appendUniqueSalonPosts,SALON_CATEGORIES,SALON_CATEGORY_CONFIG,SALON_POST_STATUSES,SALON_STATUS_LABELS,formatSalonPostContext,getSalonPostDisplayTitle,type SalonCategoryValue,type SalonFeedMode,type SalonPostView,type SalonPostStatusValue } from './model'
import { canEditSalon,type SalonFeedQuery } from './contracts'
import { Action,Chips,ConcertFilters,TopBar,Loader,dateLabel,err,styles,type Owner,useCurrentSession,useSalonOptions } from './shared-ui'
function FeedTile({post,width,onPress}:{post:SalonPostView;width:number;onPress:()=>void}){
 const theme=useAppTheme(),title=getSalonPostDisplayTitle(post)
 return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={[s.tile,{width,backgroundColor:theme.colors.surface,borderColor:theme.colors.border}]}>
  <View style={{position:'relative'}}><RemoteImage uri={resolveMediaUrl(post.media[0]?.thumbnailUrl)} label={title} resizeMode="cover" style={{width:'100%',height:width*1.02,backgroundColor:theme.colors.surfaceMuted}}/>{post.media.length>1?<Text style={s.imageCount}>{post.media.length} 图</Text>:null}</View>
  <View style={{padding:9,gap:5}}><Text numberOfLines={2} style={{color:theme.colors.text,fontSize:14,fontWeight:'700',minHeight:35}}>{title}</Text><Text numberOfLines={1} style={{color:theme.colors.textMuted,fontSize:11}}>{formatSalonPostContext(post.category,post.concert)}</Text>
   <View style={s.tileMeta}><Avatar uid={post.author.uid} label={post.author.nickname} uri={post.author.avatarUrl} size={22}/><Text numberOfLines={1} style={{color:theme.colors.textMuted,fontSize:11,flex:1}}>{post.author.nickname}</Text><Text style={{color:post.likedByMe?theme.colors.danger:theme.colors.textMuted,fontSize:11}}>{post.likedByMe?'♥':'♡'} {post.likeCount}</Text></View>
  </View>
 </Pressable>
}
export function SalonFeedScreen(){
 const theme=useAppTheme(),router=useRouter(),current=useCurrentSession(),serial=useRef(0),pending=useRef(false)
 const [category,setCategory]=useState<SalonCategoryValue|''>(''),[tourId,setTour]=useState(''),[sessionId,setSession]=useState(''),[mode,setMode]=useState<SalonFeedMode>('latest')
 const [posts,setPosts]=useState<SalonPostView[]>([]),[cursor,setCursor]=useState<string|null>(null),[seed,setSeed]=useState<string|null>(null),[hasMore,setHasMore]=useState(false),[loading,setLoading]=useState(true),[more,setMore]=useState(false),[error,setError]=useState<string|null>(null),[counts,setCounts]=useState<Record<string,number>>({})
 const {options,optionsError,reload}=useSalonOptions(current)
 const [filtersOpen,setFiltersOpen]=useState(false)
 const query=useMemo<SalonFeedQuery>(()=>({category:category||undefined,tourId:tourId||undefined,sessionId:sessionId||undefined,mode}),[category,tourId,sessionId,mode])
 const load=useCallback(async(reset=true,requestCursor?:string|null,requestSeed?:string|null)=>{
  if(!current()||(!reset&&pending.current))return
  const ticket=++serial.current;pending.current=true;if(reset){setLoading(true);setCursor(null);setSeed(null);setHasMore(false);setPosts([])}else setMore(true);setError(null)
  try{const page=await salonApi.feed({...query,cursor:reset?null:requestCursor,feedSeed:reset?null:requestSeed});if(!current()||ticket!==serial.current)return
   setPosts(old=>appendUniqueSalonPosts(old,page.posts,reset));setCursor(page.nextCursor);setHasMore(page.hasMore);setSeed(page.feedSeed);if(page.categoryCounts)setCounts(page.categoryCounts)
  }catch(cause){if(current()&&ticket===serial.current)setError(err(cause,'沙龙作品读取失败'))}
  finally{if(current()&&ticket===serial.current){pending.current=false;setLoading(false);setMore(false)}}
 },[query,current])
 useEffect(()=>{void load();return()=>{serial.current++;pending.current=false}},[load])
 const width=Math.floor((useWindowDimensions().width-34)/2)
 const selectCategory=(next:SalonCategoryValue|'')=>{setCategory(next);if(next&&mode==='recommend')setMode('latest');if(next==='TIME_TRAVEL'){setTour('');setSession('');setFiltersOpen(false)}}
 const chooseTour=(value:string)=>{setTour(value);setSession('');if(value&&mode==='recommend')setMode('latest')}
 return <Screen><TopBar title="沙龙"><Action label="我的" onPress={()=>router.push('/salon/mine' as never)}/><Action primary label="投稿" onPress={()=>router.push('/salon/upload' as never)}/></TopBar>
  <View style={[s.feedHeader,{borderBottomColor:theme.colors.border}]}>
   <View style={styles.titleLine}><Text style={{color:theme.colors.text,fontSize:20,fontWeight:'800'}}>照片与回忆</Text><Text style={{fontSize:11,color:theme.colors.textMuted,letterSpacing:2}}>SALON</Text></View>
   <Chips items={[{value:'' as const,label:'全部'+(typeof counts.all==='number'?' '+counts.all:'')},...SALON_CATEGORIES.map(value=>({value,label:SALON_CATEGORY_CONFIG[value].label+(typeof counts[value]==='number'?' '+counts[value]:'')}))]} selected={category} onSelect={selectCategory}/>
   <View style={{flexDirection:'row',gap:8,alignItems:'center'}}><View style={{flex:1}}><Chips items={[{value:'latest' as const,label:'最新'},{value:'popular' as const,label:'热门'},...(!category&&!tourId&&!sessionId?[{value:'recommend' as const,label:'推荐'}]:[])]} selected={mode} onSelect={setMode}/></View>{category!=='TIME_TRAVEL'?<Action label={filtersOpen?'收起筛选':'演唱会筛选'} onPress={()=>setFiltersOpen(v=>!v)}/>:null}</View>
   {filtersOpen&&category!=='TIME_TRAVEL'?(options?<ConcertFilters tourId={tourId} sessionId={sessionId} options={options} onTour={chooseTour} onSession={setSession}/>:optionsError?<Action label="重试读取演唱会" onPress={()=>void reload()}/>:<ActivityIndicator color={theme.colors.accent}/>):null}
  </View>
  <FlatList data={posts} numColumns={2} keyExtractor={item=>item.id} contentContainerStyle={s.grid} columnWrapperStyle={{gap:10}} initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7}
   renderItem={({item})=><FeedTile post={item} width={width} onPress={()=>router.push({pathname:'/salon/[postId]',params:{postId:item.id}} as never)}/>}
   onRefresh={()=>void load()} refreshing={loading&&posts.length>0} onEndReached={()=>{if(hasMore&&cursor&&!loading&&!error)void load(false,cursor,seed)}} onEndReachedThreshold={0.4}
   ListEmptyComponent={loading?<Loader/>:error?<ErrorView message={error} onRetry={()=>void load()}/>:<EmptyView message="该分类暂时没有作品"/>}
   ListFooterComponent={posts.length?(more?<Loader/>:error?<Action label="加载失败，重试" onPress={()=>void load(false,cursor,seed)}/>:hasMore?<Action label="加载更多" onPress={()=>void load(false,cursor,seed)}/>:<Text style={{textAlign:'center',fontSize:12,padding:16,color:theme.colors.textMuted}}>已浏览全部</Text>):null}/>
 </Screen>
}
export function SalonMineScreen({owner}:{owner:Owner}){
 const theme=useAppTheme(),router=useRouter(),current=useCurrentSession(),serial=useRef(0),busy=useRef(false)
 const [posts,setPosts]=useState<SalonPostView[]>([]),[filter,setFilter]=useState<SalonPostStatusValue|'ALL'>('ALL'),[loading,setLoading]=useState(true),[error,setError]=useState<string|null>(null),[removing,setRemoving]=useState('')
 const load=useCallback(async()=>{const ticket=++serial.current;setLoading(true);setError(null);try{const list=await salonApi.mine(owner.id);if(current()&&ticket===serial.current)setPosts(list)}catch(cause){if(current()&&ticket===serial.current)setError(err(cause,'投稿列表读取失败'))}finally{if(current()&&ticket===serial.current)setLoading(false)}},[current,owner.id])
 useFocusEffect(useCallback(()=>{void load();return()=>{serial.current++}},[load]))
 const remove=(post:SalonPostView)=>{if(!canEditSalon(post,owner.id)||busy.current)return;Alert.alert('删除作品','删除后无法恢复，确认删除？',[{text:'取消',style:'cancel'},{text:'删除',style:'destructive',onPress:()=>{if(!current()||busy.current)return;busy.current=true;setRemoving(post.id);void salonApi.remove(post.id).then(result=>{if(result.ok!==true)throw Error('删除失败');if(current())setPosts(old=>old.filter(item=>item.id!==post.id))}).catch(cause=>{if(current())Alert.alert('删除失败',err(cause,'请稍后重试'))}).finally(()=>{busy.current=false;if(current())setRemoving('')})}}])}
 return <Screen><TopBar title="我的投稿"><Action primary label="投稿" onPress={()=>router.push('/salon/upload' as never)}/></TopBar>
  <View style={{padding:12,gap:5}}><Chips items={[{value:'ALL' as const,label:'全部 '+posts.length},...SALON_POST_STATUSES.map(value=>({value,label:SALON_STATUS_LABELS[value]+' '+posts.filter(p=>p.status===value).length}))]} selected={filter} onSelect={setFilter}/>{posts.length===100?<Text style={{fontSize:12,color:theme.colors.textMuted}}>显示最近 100 件投稿</Text>:null}</View>
  <FlatList data={filter==='ALL'?posts:posts.filter(p=>p.status===filter)} keyExtractor={p=>p.id} contentContainerStyle={{padding:12}} onRefresh={()=>void load()} refreshing={loading&&posts.length>0}
   ListEmptyComponent={loading?<Loader/>:error?<ErrorView message={error} onRetry={()=>void load()}/>:<EmptyView message="暂无该状态的投稿"/>}
   ListHeaderComponent={error&&posts.length?<ErrorView message={error} onRetry={()=>void load()}/>:null}
   renderItem={({item})=><View style={[s.mineRow,{borderColor:theme.colors.border,backgroundColor:theme.colors.surface}]}>
    <Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/salon/[postId]',params:{postId:item.id}} as never)}><RemoteImage uri={resolveMediaUrl(item.media[0]?.thumbnailUrl)} label={getSalonPostDisplayTitle(item)} resizeMode="cover" style={{width:86,height:100,backgroundColor:theme.colors.surfaceMuted,borderRadius:4}}/></Pressable>
    <View style={{flex:1,gap:5}}><Text style={{color:item.status==='REJECTED'?theme.colors.danger:theme.colors.accent,fontSize:12,fontWeight:'700'}}>{SALON_STATUS_LABELS[item.status]}</Text><Text numberOfLines={2} style={{fontSize:15,fontWeight:'700',color:theme.colors.text}}>{getSalonPostDisplayTitle(item)}</Text><Text numberOfLines={1} style={{fontSize:11,color:theme.colors.textMuted}}>{formatSalonPostContext(item.category,item.concert)} · {dateLabel(item.createdAt)}</Text>{item.status==='REJECTED'&&item.rejectReason?<Text style={{color:theme.colors.danger,fontSize:12}}>{item.rejectReason}</Text>:null}
     <View style={styles.rowActions}><Action label="查看" onPress={()=>router.push({pathname:'/salon/[postId]',params:{postId:item.id}} as never)}/><Action label="编辑" disabled={!!removing} onPress={()=>router.push({pathname:'/salon/[postId]/edit',params:{postId:item.id}} as never)}/><Action danger label={removing===item.id?'删除中':'删除'} disabled={!!removing} onPress={()=>remove(item)}/></View>
    </View>
   </View>}/>
 </Screen>
}
const s=StyleSheet.create({feedHeader:{padding:12,gap:8,borderBottomWidth:StyleSheet.hairlineWidth},grid:{padding:12,paddingBottom:24},tile:{borderWidth:StyleSheet.hairlineWidth,borderRadius:5,overflow:'hidden',marginBottom:10},tileMeta:{flexDirection:'row',alignItems:'center',gap:4},imageCount:{position:'absolute',right:6,bottom:6,backgroundColor:'rgba(0,0,0,.6)',paddingHorizontal:5,paddingVertical:3,borderRadius:3,color:'#fff',fontSize:11},mineRow:{flexDirection:'row',gap:10,padding:9,borderWidth:StyleSheet.hairlineWidth,borderRadius:5,marginBottom:9}})
