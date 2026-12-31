import {useRef,useState} from 'react'
import {Modal,Pressable,StyleSheet,Text,View} from 'react-native'
import * as Clipboard from 'expo-clipboard'
import {apiClient} from '@/src/api/client'
import {useAppTheme} from '@/src/theme'
import {useNativePopupBlocker} from '@/src/lib/native-popup-priority'
import {PrescriptionSaveAction} from '@/src/components/PrescriptionSaveAction'
import {PrescriptionShareAction} from '@/src/components/PrescriptionShareAction'
import {SharePlaneIcon} from '@/src/components/SharePlaneIcon'
import type {PrescriptionDraw} from '@/src/types/phase5'
import type {PrescriptionArtworkIdentity} from '@/src/lib/prescription-artwork-identity'

export function PrescriptionActionMenu({draw,uid,nickname,avatarUrl}:Readonly<{draw:PrescriptionDraw}&PrescriptionArtworkIdentity>){
 const theme=useAppTheme(),[open,setOpen]=useState(false),[feedback,setFeedback]=useState(''),copyPending=useRef(false)
 useNativePopupBlocker(open)
 const generation=apiClient.getSessionGeneration(),owner=useRef(generation)
 const update=()=>owner.current===apiClient.getSessionGeneration()
 const copy=async()=>{
  if(copyPending.current||!draw.lyric?.text||!update())return
  copyPending.current=true
  try{const ok=await Clipboard.setStringAsync(draw.lyric.text);if(update())setFeedback(ok?'已复制歌词':'请稍后再试')}
  catch{if(update())setFeedback('请稍后再试')}
  finally{copyPending.current=false}
 }
 return <>
  <Pressable accessibilityRole="button" accessibilityLabel="处方分享与保存" testID="prescription-artwork-share" onPress={()=>{if(update()){setFeedback('');setOpen(true)}}} style={({pressed})=>[styles.trigger,{backgroundColor:theme.colors.surface,borderColor:theme.colors.border,opacity:pressed ? .72 : .96}]}><SharePlaneIcon color={theme.colors.accent} size={21}/></Pressable>
  <Modal transparent animationType="fade" visible={open} onRequestClose={()=>setOpen(false)}>
   <View style={styles.backdrop}><Pressable accessibilityRole="button" accessibilityLabel="关闭处方分享菜单" style={StyleSheet.absoluteFill} onPress={()=>setOpen(false)}/>
    <View accessibilityViewIsModal style={[styles.panel,{backgroundColor:theme.colors.surface,borderColor:theme.colors.border}]}><Text style={[styles.heading,{color:theme.colors.text}]}>处方分享</Text>
      <View style={styles.rows}><PrescriptionSaveAction menuItem draw={draw} uid={uid} nickname={nickname} avatarUrl={avatarUrl}/><PrescriptionShareAction menuItem draw={draw} uid={uid} nickname={nickname} avatarUrl={avatarUrl}/><Pressable accessibilityRole="button" accessibilityLabel="复制歌词" onPress={()=>void copy()} style={[styles.copy,{borderColor:theme.colors.border}]}><Text style={[styles.label,{color:theme.colors.text}]}>复制歌词</Text></Pressable></View>
      {feedback?<Text accessibilityLiveRegion="polite" style={[styles.feedback,{color:theme.colors.textMuted}]}>{feedback}</Text>:null}
    </View>
   </View>
  </Modal>
 </>
}
const styles=StyleSheet.create({trigger:{position:'absolute',top:8,right:8,width:42,height:42,borderRadius:21,borderWidth:StyleSheet.hairlineWidth,alignItems:'center',justifyContent:'center'},backdrop:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(0,0,0,.22)'},panel:{width:'78%',maxWidth:310,borderRadius:12,borderWidth:StyleSheet.hairlineWidth,padding:14,gap:10},heading:{textAlign:'center',fontWeight:'700',fontSize:15},rows:{alignItems:'stretch',gap:8},copy:{borderWidth:StyleSheet.hairlineWidth,borderRadius:8,minHeight:44,paddingHorizontal:16,alignItems:'center',justifyContent:'center'},label:{fontSize:14,fontWeight:'700'},feedback:{textAlign:'center',fontSize:12}})
