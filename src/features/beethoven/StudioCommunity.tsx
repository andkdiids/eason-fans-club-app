import { useCallback,useEffect,useRef,useState } from 'react'
import { ActivityIndicator, Alert, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import { apiClient,getUserFacingErrorMessage } from '@/src/api/client'
import { profileApi } from '@/src/api/profile'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { env } from '@/src/config/env'
import { useAppTheme } from '@/src/theme'
import { formatPublicUid, profileRouteForUid } from '@/src/lib/user-identity'
import { studioThumbnailSource } from './core/studio-ownership'
import { studioCommunityApi,validStudioId,type StudioCreator,type StudioPublicProject,type StudioAuthorWork } from './core/community-api'

export function useStudioFence() {
 const [generation]=useState(()=>apiClient.getSessionGeneration()),[scope]=useState(()=>randomUUID()),mounted=useRef(true)
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 return {scope,current:useCallback(()=>mounted.current&&generation===apiClient.getSessionGeneration(),[generation])}
}
export function StudioAction({label,onPress,disabled=false,primary=false}:{label:string;onPress:()=>void;disabled?:boolean;primary?:boolean}){
 const {colors}=useAppTheme()
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} onPress={onPress} disabled={disabled} style={[styles.action,{borderColor:colors.border,backgroundColor:primary?colors.accent:colors.surface,opacity:disabled?.5:1}]}><Text style={{color:primary?'#fff':colors.accent,fontSize:13,fontWeight:'600'}}>{label}</Text></Pressable>
}
export function StudioHeader({title}:{title:string}){
 const router=useRouter(),{colors}=useAppTheme()
 return <View style={[styles.header,{borderBottomColor:colors.border}]}><Pressable accessibilityRole="button" accessibilityLabel="返回" hitSlop={8} onPress={()=>router.back()} style={styles.back}><Text style={{fontSize:15,color:colors.accent}}>‹ 返回</Text></Pressable><Text style={{flex:1,textAlign:'center',fontSize:17,color:colors.text,fontWeight:'700'}}>{title}</Text><View style={styles.back}/></View>
}
export function StudioCover({id,url,scope}:{id:string;url:string|null|undefined;scope:string}){
 const {colors}=useAppTheme(),source=studioThumbnailSource(url,id,env.apiBaseUrl,scope,apiClient.getAccessToken(),apiClient.getProtectedMediaHeaders())
 const [failed,setFailed]=useState(false)
 useEffect(()=>setFailed(false),[source?.uri])
 return <View style={[styles.cover,{backgroundColor:colors.surfaceMuted}]}>{source&&!failed?<Image key={scope+source.uri} source={source} resizeMode="contain" onError={()=>setFailed(true)} style={StyleSheet.absoluteFill}/>:<Text style={{color:colors.textMuted,fontSize:12}}>作品预览</Text>}</View>
}
export function StudioCreatorCard({creator,onClose}:{creator:StudioCreator;onClose:()=>void}){
 const router=useRouter(),{colors}=useAppTheme(),{user}=useAuth(),{current}=useStudioFence()
 const [following,setFollowing]=useState<boolean|null>(null),[busy,setBusy]=useState(false),locked=useRef(false)
 const self=user?.id===creator.id
 useEffect(()=>{if(self)return;let active=true;void profileApi.relationship(creator.id).then(v=>{if(active&&current()&&typeof v.relationship?.viewerFollowsTarget==='boolean'&&!v.relationship.blocked)setFollowing(v.relationship.viewerFollowsTarget)}).catch(()=>undefined);return()=>{active=false}},[creator.id,current,self])
 const toggle=async()=>{if(following===null||locked.current||!current())return;locked.current=true;setBusy(true);try{const result=await (following?profileApi.unfollow(creator.id):profileApi.follow(creator.id));if(current())setFollowing(result.followed)}catch(e){if(current())Alert.alert('操作失败',getUserFacingErrorMessage(e,'稍后重试。'))}finally{locked.current=false;if(current())setBusy(false)}}
 return <Modal transparent animationType="fade" visible onRequestClose={onClose}><View style={styles.modal}><Pressable style={StyleSheet.absoluteFill} accessibilityLabel="关闭名片" onPress={onClose}/><View style={[styles.sheet,{backgroundColor:colors.surface}]}><Avatar uid={creator.uid} uri={creator.avatar} label={creator.name} size={58}/><Text style={{fontWeight:'700',fontSize:18,color:colors.text}}>{creator.name}</Text><Text style={{color:colors.textMuted}}>UID {formatPublicUid(creator.uid)}</Text>{creator.description?<Text numberOfLines={3} style={{color:colors.textMuted,textAlign:'center'}}>{creator.description}</Text>:null}<View style={styles.actions}>{!self?<StudioAction label={following===null?'关注状态未知':following?'已关注':'关注'} disabled={busy||following===null} onPress={()=>void toggle()}/>:null}<StudioAction primary label="查看主页" onPress={()=>{const route=profileRouteForUid(creator.uid);onClose();if(route)router.push(route)}}/></View><StudioAction label="关闭" onPress={onClose}/></View></View></Modal>
}
export function StudioPublicCard({project,scope,onOpen,onCreator}:{project:StudioPublicProject;scope:string;onOpen:()=>void;onCreator:()=>void}){
 const {colors}=useAppTheme()
 return <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}><Pressable accessibilityRole="button" accessibilityLabel={'查看作品：'+project.title} onPress={onOpen}><StudioCover id={project.id} url={project.physicalCoverImage||project.thumbnailUrl} scope={scope}/><Text numberOfLines={2} style={[styles.title,{color:colors.text}]}>{project.title}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={'作者：'+project.creator.name} onPress={onCreator} style={styles.author}><Avatar uid={project.creator.uid} uri={project.creator.avatar} label={project.creator.name} size={22}/><Text numberOfLines={1} style={{flex:1,fontSize:12,color:colors.textMuted}}>{project.creator.name}</Text></Pressable><Text style={{fontSize:11,color:colors.textMuted}}>♡ {project.likeCount??0}　收藏 {project.favoriteCount??0}</Text></View>
}
export function StudioAuthorWorks({uid}:{uid:number}){
 const {user,sessionGeneration}=useAuth()
 return <AuthorWorksAccount key={uid+':'+user?.id+':'+sessionGeneration} uid={uid}/>
}
function AuthorWorksAccount({uid}:{uid:number}){
 const {colors}=useAppTheme(),router=useRouter(),{current,scope}=useStudioFence()
 const [items,setItems]=useState<StudioAuthorWork[]>([]),[page,setPage]=useState(1),[more,setMore]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[visible,setVisible]=useState(true)
 const request=useRef(0)
 const load=useCallback(async(next:number)=>{const id=++request.current;setLoading(true);setError('');try{const result=await studioCommunityApi.author(uid,next);if(!current()||id!==request.current)return;setVisible(result.visibility?.visible!==false);setItems(result.visibility?.visible===false?[]:result.items.filter(x=>validStudioId(x.id)));setPage(result.pagination.page);setMore(result.pagination.hasMore)}catch(e){if(current()&&id===request.current){setItems([]);setError(getUserFacingErrorMessage(e,'作品暂时无法加载'))}}finally{if(current()&&id===request.current)setLoading(false)}},[current,uid])
 useEffect(()=>{void load(1);return()=>{request.current++}},[load])
 return <View style={{paddingHorizontal:12,paddingBottom:12,gap:10}}>{loading?<ActivityIndicator color={colors.accent}/>:error?<><Text style={{color:colors.textMuted}}>{error}</Text><StudioAction label="重试" onPress={()=>void load(page)}/></>:!visible||!items.length?<Text style={{color:colors.textMuted,textAlign:'center',padding:16}}>{visible?'暂无公开创作作品':'该用户未公开作品'}</Text>:<View style={styles.grid}>{items.map(item=><Pressable key={item.id} style={[styles.card,{borderColor:colors.border}]} onPress={()=>router.push({pathname:'/beethoven/project/[projectId]',params:{projectId:item.id}} as never)}><StudioCover id={item.id} url={item.coverUrl} scope={scope}/><Text numberOfLines={2} style={[styles.title,{color:colors.text}]}>{item.title}</Text><Text style={{fontSize:12,color:colors.textMuted}}>♡ {item.likeCount}</Text></Pressable>)}</View>}{!loading&&!error&&visible&&(page>1||more)?<View style={styles.actions}><StudioAction label="上一页" disabled={page<=1} onPress={()=>void load(page-1)}/><Text style={{color:colors.textMuted}}>第 {page} 页</Text><StudioAction label="下一页" disabled={!more} onPress={()=>void load(page+1)}/></View>:null}</View>
}
export const styles=StyleSheet.create({header:{minHeight:52,flexDirection:'row',alignItems:'center',paddingHorizontal:12,borderBottomWidth:StyleSheet.hairlineWidth},back:{width:62,minHeight:44,justifyContent:'center'},action:{minHeight:40,paddingHorizontal:13,alignItems:'center',justifyContent:'center',borderWidth:StyleSheet.hairlineWidth,borderRadius:5},cover:{width:'100%',aspectRatio:1,alignItems:'center',justifyContent:'center',overflow:'hidden'},grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:10},card:{width:'48.7%',borderWidth:StyleSheet.hairlineWidth,borderRadius:7,padding:7,gap:6,overflow:'hidden'},title:{fontWeight:'600',fontSize:14,marginTop:6},author:{flexDirection:'row',alignItems:'center',gap:6,minHeight:30},actions:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,flexWrap:'wrap'},modal:{flex:1,backgroundColor:'#0008',justifyContent:'center',alignItems:'center',padding:28},sheet:{width:'100%',maxWidth:360,padding:22,borderRadius:12,alignItems:'center',gap:12}})
