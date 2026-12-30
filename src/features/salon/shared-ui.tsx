import { useCallback,useEffect,useRef,useState,type ReactNode } from 'react'
import { ActivityIndicator,FlatList,Modal,Pressable,ScrollView,StyleSheet,Text,View } from 'react-native'
import { useRouter } from 'expo-router'
import { apiClient,getUserFacingErrorMessage } from '@/src/api/client'
import { salonApi } from '@/src/api/salon'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'
import { formatSalonSession,type SalonOptions } from './model'
export type Owner={id:string;uid:number;nickname:string}
export function SalonAuthGate({children}:{children:(owner:Owner)=>ReactNode}) {
 const {status,user,sessionGeneration}=useAuth()
 if(status!=='authenticated'||!user)return <Screen><ErrorView title="需要登录" message="登录后才能使用沙龙。"/></Screen>
 return <View style={{flex:1}} key={user.id+':'+sessionGeneration}>{children(user)}</View>
}
export function useCurrentSession(){
 const mounted=useRef(true),generation=useRef(apiClient.getSessionGeneration())
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 return useCallback(()=>mounted.current&&generation.current===apiClient.getSessionGeneration(),[])
}
export const err=(cause:unknown,fallback:string)=>getUserFacingErrorMessage(cause,fallback)
export const dateLabel=(value:string)=>{const date=new Date(value);return Number.isNaN(+date)?'':date.toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'})}
export function TopBar({title,children}:{title:string;children?:ReactNode}){
 const theme=useAppTheme(),router=useRouter()
 return <View style={[styles.topBar,{borderBottomColor:theme.colors.border}]}>
  <Pressable accessibilityRole="button" accessibilityLabel="返回" style={styles.topSide} onPress={()=>router.canGoBack()?router.back():router.replace('/salon' as never)}><Text style={{color:theme.colors.accent,fontSize:15,fontWeight:'600'}}>‹ 返回</Text></Pressable>
  <Text accessibilityRole="header" numberOfLines={1} style={[styles.topTitle,{color:theme.colors.text}]}>{title}</Text>
  <View style={styles.rightActions}>{children}</View>
 </View>
}
export function Action({label,onPress,primary,disabled=false,danger=false}:{label:string;onPress:()=>void;primary?:boolean;disabled?:boolean;danger?:boolean}){
 const theme=useAppTheme()
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.action,{backgroundColor:primary?theme.colors.accent:theme.colors.surface,borderColor:primary?theme.colors.accent:theme.colors.border,opacity:disabled?.5:1}]}><Text style={{color:primary?'#fff':danger?theme.colors.danger:theme.colors.accent,fontWeight:'600',fontSize:13}}>{label}</Text></Pressable>
}
export function Chips<T extends string>({items,selected,onSelect}:{items:readonly {value:T;label:string}[];selected:T;onSelect:(value:T)=>void}){
 const theme=useAppTheme()
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{flexGrow:0,flexShrink:0}} contentContainerStyle={styles.chips}>{items.map(({value,label})=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:value===selected}} style={[styles.chip,{backgroundColor:value===selected?theme.colors.accentSoft:theme.colors.surface,borderColor:value===selected?theme.colors.accent:theme.colors.border}]} onPress={()=>onSelect(value)}><Text numberOfLines={1} style={{color:value===selected?theme.colors.accent:theme.colors.textMuted,fontSize:12,fontWeight:value===selected?'700':'400'}}>{label}</Text></Pressable>)}</ScrollView>
}
function OptionsPicker({label,value,options,onSelect}:{label:string;value:string;options:{value:string;label:string}[];onSelect:(value:string)=>void}){
 const theme=useAppTheme(),[open,setOpen]=useState(false)
 return <><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={()=>setOpen(true)} style={[styles.optionButton,{borderColor:theme.colors.border,backgroundColor:theme.colors.surface}]}>
  <Text style={{color:theme.colors.textMuted,fontSize:12}}>{label}</Text><Text numberOfLines={1} style={{color:theme.colors.text,flex:1,fontSize:13,textAlign:'right'}}>{options.find(o=>o.value===value)?.label||'请选择'} ▾</Text></Pressable>
  <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)}><View style={styles.modalBackdrop}><View style={[styles.modalSheet,{backgroundColor:theme.colors.surface}]}>
   <Text style={{color:theme.colors.text,fontSize:16,fontWeight:'700',padding:12}}>{label}</Text>
   <FlatList data={options} keyExtractor={item=>item.value||'none'} keyboardShouldPersistTaps="handled" renderItem={({item})=><Pressable accessibilityRole="button" onPress={()=>{onSelect(item.value);setOpen(false)}} style={[styles.modalOption,{borderBottomColor:theme.colors.border}]}><Text style={{color:item.value===value?theme.colors.accent:theme.colors.text}}>{item.label}</Text></Pressable>}/>
   <Action label="关闭" onPress={()=>setOpen(false)}/>
  </View></View></Modal></>
}
export function ConcertFilters({tourId,sessionId,options,onTour,onSession,required=false}:{tourId:string;sessionId:string;options:SalonOptions;onTour:(value:string)=>void;onSession:(value:string)=>void;required?:boolean}){
 const tour=options.tours.find(t=>t.id===tourId)
 return <View style={{gap:5}}><OptionsPicker label="演唱会" value={tourId} options={[{value:'',label:required?'请选择':'全部／不关联'},...options.tours.map(t=>({value:t.id,label:t.name}))]} onSelect={onTour}/>
 {tour?<OptionsPicker label="场次" value={sessionId} options={[{value:'',label:required?'请选择':'全部场次'},...tour.sessions.map(s=>({value:s.id,label:formatSalonSession(s)}))]} onSelect={onSession}/>:null}</View>
}
export function useSalonOptions(current:()=>boolean) {
 const [options,setOptions]=useState<SalonOptions|null>(null),[optionsError,setOptionsError]=useState<string|null>(null)
 const reload=useCallback(async()=>{try{const data=await salonApi.options();if(current()){setOptions(data);setOptionsError(null)}}catch(cause){if(current())setOptionsError(err(cause,'演唱会列表读取失败'))}},[current])
 useEffect(()=>{void reload()},[reload])
 return {options,optionsError,reload}
}
export function Loader(){const theme=useAppTheme();return <ActivityIndicator color={theme.colors.accent} style={{padding:32}}/>}
export const styles=StyleSheet.create({
 topBar:{height:52,borderBottomWidth:StyleSheet.hairlineWidth,flexDirection:'row',alignItems:'center',paddingHorizontal:12,gap:6},topSide:{minWidth:50,minHeight:42,justifyContent:'center'},topTitle:{fontWeight:'800',fontSize:17,flex:1,textAlign:'center'},rightActions:{flexDirection:'row',alignItems:'center',gap:5,minWidth:50,justifyContent:'flex-end'},action:{minHeight:34,borderWidth:StyleSheet.hairlineWidth,borderRadius:5,alignItems:'center',justifyContent:'center',paddingHorizontal:10,paddingVertical:5},chips:{flexDirection:'row',gap:5,alignItems:'center',paddingVertical:2},chip:{paddingHorizontal:10,height:30,justifyContent:'center',borderWidth:StyleSheet.hairlineWidth,borderRadius:4},titleLine:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},rowActions:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:7},input:{borderWidth:StyleSheet.hairlineWidth,borderRadius:5,minHeight:40,padding:9,fontSize:14},optionButton:{height:35,borderRadius:4,borderWidth:StyleSheet.hairlineWidth,paddingHorizontal:9,flexDirection:'row',alignItems:'center',gap:6},modalBackdrop:{flex:1,backgroundColor:'rgba(0,0,0,.5)',justifyContent:'center',padding:24},modalSheet:{maxHeight:'75%',borderRadius:6,padding:10},modalOption:{padding:12,borderBottomWidth:StyleSheet.hairlineWidth},
})
