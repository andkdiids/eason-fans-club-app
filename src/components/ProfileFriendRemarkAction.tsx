import {useCallback,useEffect,useRef,useState} from 'react'
import {ActivityIndicator,KeyboardAvoidingView,Modal,Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native'
import {apiClient,getUserFacingErrorMessage} from '@/src/api/client'
import {readFriendRemark,saveFriendRemark,type RemarkTarget} from '@/src/api/friend-remark'
import {useAuth} from '@/src/auth/AuthProvider'
import {publishFriendRemarkChange} from '@/src/lib/friend-remark-events'
import {useNativePopupBlocker} from '@/src/lib/native-popup-priority'
import {useAppTheme} from '@/src/theme'

export function ProfileFriendRemarkAction({uid,userId,disabled,inHero=false}:{uid:number;userId:string;disabled:boolean;inHero?:boolean}){
  const {status,user,sessionGeneration}=useAuth()
  if(status!=='authenticated'||!user||user.id===userId)return null
  return <RemarkEditor key={`${user.id}:${sessionGeneration}:${userId}:${uid}`} target={{uid,userId,viewerId:user.id}} disabled={disabled} inHero={inHero}/>
}
function RemarkEditor({target,disabled,inHero}:{target:RemarkTarget;disabled:boolean;inHero:boolean}){
  const {colors}=useAppTheme()
  const [visible,setVisible]=useState(false),[status,setStatus]=useState<'loading'|'ready'|'saving'|'error'>('loading')
  const [value,setValue]=useState(''),[error,setError]=useState('')
  const [generation]=useState(()=>apiClient.getSessionGeneration())
  const sequence=useRef(0),saving=useRef(false)
  const current=useCallback((ticket:number)=>ticket===sequence.current&&generation===apiClient.getSessionGeneration(),[generation])
  useNativePopupBlocker(visible)
  useEffect(()=>()=>{sequence.current++},[])
  const load=async()=>{
    const ticket=++sequence.current
    setVisible(true);setStatus('loading');setError('');setValue('')
    try{const result=await readFriendRemark(target);if(current(ticket)){setValue(result??'');setStatus('ready')}}
    catch(cause){if(current(ticket)){setError(getUserFacingErrorMessage(cause,'无法读取好友备注，请重试'));setStatus('error')}}
  }
  const close=()=>{if(saving.current)return;sequence.current++;setVisible(false);setValue('');setError('')}
  const save=async()=>{
    if(status!=='ready'||saving.current||generation!==apiClient.getSessionGeneration())return
    const ticket=++sequence.current;saving.current=true;setStatus('saving');setError('')
    try{await saveFriendRemark(target,value);if(current(ticket)){publishFriendRemarkChange(generation);setVisible(false);setValue('')}}
    catch(cause){if(current(ticket)){setError(getUserFacingErrorMessage(cause,'备注保存失败，请重试'));setStatus('ready')}}
    finally{saving.current=false}
  }
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="设置好友备注" testID="profile-friend-remark" onPress={()=>void load()} disabled={disabled} style={[styles.button,{borderColor:colors.border,opacity:disabled ? .55 : 1},inHero&&styles.heroButton]}><Text style={{color:inHero?'#fff':colors.text,fontSize:inHero?12:undefined}}>备注</Text></Pressable>
    <Modal transparent visible={visible} animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={[styles.backdrop,{backgroundColor:colors.modalScrim}]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="关闭备注编辑" disabled={status==='saving'}/>
        <View accessibilityViewIsModal style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}>
          <Text style={[styles.title,{color:colors.text}]}>设置好友备注</Text>
          {status==='loading'?<ActivityIndicator color={colors.accent}/>:status==='error'?null:<TextInput accessibilityLabel="好友备注" value={value} onChangeText={setValue} editable={status==='ready'} maxLength={20} placeholder="填写备注（留空清除）" placeholderTextColor={colors.textMuted} style={[styles.input,{borderColor:colors.border,color:colors.text,backgroundColor:colors.background}]}/>}
          {error?<Text accessibilityLiveRegion="polite" style={{fontSize:12,color:colors.danger}}>{error}</Text>:null}
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={close} disabled={status==='saving'} style={[styles.action,{borderColor:colors.border}]}><Text style={{color:colors.text}}>取消</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={status==='loading'||status==='saving'} onPress={()=>void(status==='error'?load():save())} style={[styles.action,{borderColor:colors.accent,opacity:(status==='loading'||status==='saving') ? .5 : 1}]}><Text style={{color:colors.accent}}>{status==='error'?'重试':status==='saving'?'保存中…':'保存'}</Text></Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </>
}
const styles=StyleSheet.create({
  heroButton:{flex:0,minWidth:0,minHeight:32,paddingHorizontal:10,borderRadius:5,borderColor:'rgba(255,255,255,0.64)',backgroundColor:'rgba(0,0,0,0.46)'},
  button:{flex:1,minWidth:0,minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:StyleSheet.hairlineWidth,borderRadius:6,paddingHorizontal:8},
  backdrop:{flex:1,alignItems:'center',justifyContent:'center',padding:20},panel:{width:'100%',maxWidth:360,padding:18,borderWidth:StyleSheet.hairlineWidth,borderRadius:12,gap:12},title:{fontSize:17,fontWeight:'700'},input:{minHeight:44,borderWidth:1,borderRadius:6,paddingHorizontal:10,fontSize:15},actions:{flexDirection:'row',gap:8},action:{flex:1,minHeight:44,borderWidth:1,borderRadius:6,alignItems:'center',justifyContent:'center'}
})
