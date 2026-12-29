import { useCallback,useEffect,useRef,useState } from 'react'
import { ActivityIndicator,Pressable,StyleSheet,Text,View } from 'react-native'
import { useLocalSearchParams,useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'
import { useAuth } from '@/src/auth/AuthProvider'
import { notificationWebUrl } from '@/src/lib/notification-route'

export default function NotificationWebTarget(){
  const {target}=useLocalSearchParams<{target:string}>()
  const url=notificationWebUrl(typeof target==='string'?target:null)
  const router=useRouter(),theme=useAppTheme(),{status}=useAuth()
  const [loading,setLoading]=useState(false),[failed,setFailed]=useState(false)
  const attempted=useRef<string|null>(null),busy=useRef(false),active=useRef(true)
  useEffect(()=>{active.current=true;return()=>{active.current=false}},[])
  const back=useCallback(()=>router.canGoBack()?router.back():router.replace('/(tabs)/notifications'),[router])
  const open=useCallback(async()=>{
    if(!url||status!=='authenticated'||busy.current)return
    busy.current=true;setLoading(true);setFailed(false)
    try {
      // Official HTTPS web-only feature. Browser uses its own login session;
      // no native credentials are transferred and no external host is accepted.
      await WebBrowser.openBrowserAsync(url)
      if(active.current)back()
    }catch{
      if(active.current)setFailed(true)
    }finally{
      busy.current=false;if(active.current)setLoading(false)
    }
  },[back,status,url])
  useEffect(()=>{if(url&&status==='authenticated'&&attempted.current!==url){attempted.current=url;void open()}},[open,status,url])
  return <Screen><View style={styles.content}><Text style={[styles.title,{color:theme.colors.text}]}>{url?'前往网页查看':'通知地址无效'}</Text>
    <Text style={{color:theme.colors.textMuted,lineHeight:20,textAlign:'center'}}>{url?'此功能暂未接入 App，已定位官网对应页面。如网页要求登录，请使用网页自己的登录会话。':'该通知没有可安全打开的目标。'}</Text>
    {loading?<ActivityIndicator color={theme.colors.accent}/>:null}{failed?<Text style={{color:theme.colors.danger}}>暂时无法打开网页，请重试。</Text>:null}
    {url&&status==='authenticated'&&!loading?<Pressable accessibilityRole="button" style={styles.action} onPress={()=>void open()}><Text style={{color:theme.colors.accent,fontWeight:'700'}}>打开对应网页</Text></Pressable>:null}
    <Pressable accessibilityRole="button" style={styles.action} onPress={back}><Text style={{color:theme.colors.textMuted}}>返回通知</Text></Pressable></View></Screen>
}
const styles=StyleSheet.create({content:{flex:1,padding:24,justifyContent:'center',alignItems:'center',gap:14},title:{fontSize:19,fontWeight:'700'},action:{minHeight:44,minWidth:130,alignItems:'center',justifyContent:'center'}})
