import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {AppState,Linking,Pressable,Text,View,StyleSheet} from 'react-native'
import {AudioModule,RecordingPresets,setAudioModeAsync,useAudioRecorder,useAudioRecorderState,useAudioPlayer,useAudioPlayerStatus} from 'expo-audio'
import {File} from 'expo-file-system'
import * as Crypto from 'expo-crypto'
import {useFocusEffect} from 'expo-router'
import {useAppTheme} from '@/src/theme'
import type {VoicePermission} from '@/src/api/voice-comments'
import {voiceAudioCoordinator} from '@/src/lib/voice-audio-coordinator'

export type VoiceDraft={uri:string;requestKey:string;durationMs:number;peaks:number[];ownerKey:string}
const OPTIONS={...RecordingPresets.HIGH_QUALITY,directory:'cache' as const,numberOfChannels:1,sampleRate:24000,bitRate:40000,isMeteringEnabled:true}
export function discardVoiceDraft(draft:VoiceDraft|null){if(draft?.uri.startsWith('file://'))try{const file=new File(draft.uri);if(file.exists)file.delete()}catch{/* ephemeral cache */}}
export function VoiceCommentRecorder({permission,ownerKey,draft,onDraft,onClose,onBusyChange,disabled}:{permission:VoicePermission;ownerKey:string;draft:VoiceDraft|null;onDraft:(v:VoiceDraft|null)=>void;onClose:()=>void;onBusyChange:(busy:boolean)=>void;disabled:boolean}){
 const theme=useAppTheme(),recorder=useAudioRecorder(OPTIONS),state=useAudioRecorderState(recorder,100),player=useAudioPlayer(null,{updateInterval:150}),playback=useAudioPlayerStatus(player)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[denied,setDenied]=useState(false),[recording,setRecording]=useState(false),[peaks,setPeaks]=useState<number[]>([])
 const lease=useRef<number|null>(null),recordingRef=useRef(false),busyRef=useRef(false),active=useRef(true),timer=useRef<ReturnType<typeof setTimeout>|null>(null),peakRef=useRef<number[]>([]),duration=useRef(0),draftRef=useRef(draft)
 useLayoutEffect(()=>{draftRef.current=draft},[draft])
 useEffect(()=>{onBusyChange(busy||recording);return()=>onBusyChange(false)},[busy,recording,onBusyChange])
 const clearTimer=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null}
 const stopOnly=useCallback(async(save:boolean)=>{
  clearTimer();player.pause()
  if(!recordingRef.current)return
  recordingRef.current=false;if(active.current)setRecording(false)
  try{if(recorder.getStatus().isRecording)await recorder.stop();const uri=recorder.uri;const ms=Math.max(duration.current,recorder.getStatus().durationMillis||0)
   if(active.current&&save&&uri&&ms>=1000){const next={uri,requestKey:Crypto.randomUUID(),durationMs:ms,peaks:peakRef.current,ownerKey};discardVoiceDraft(draftRef.current);onDraft(next)}
   else if(uri?.startsWith('file://')){try{new File(uri).delete()}catch{/* cache file */}if(active.current&&save)setError('錄音不足1秒或錄音被中斷')}
  }catch{if(active.current)setError('錄音未能完成，請重新錄製')}
  finally{await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true,shouldPlayInBackground:false}).catch(()=>{})}
 },[ownerKey,onDraft,player,recorder])
 const finish=useCallback(async(save:boolean)=>{const token=lease.current;lease.current=null;await stopOnly(save);if(token!==null)await voiceAudioCoordinator.release(token)},[stopOnly])
 useEffect(()=>{if(!recordingRef.current)return;if(state.durationMillis>0)duration.current=state.durationMillis;if(typeof state.metering==='number'&&Number.isFinite(state.metering)){const amplitude=Math.max(0,Math.min(1,(state.metering+60)/60));peakRef.current=[...peakRef.current,amplitude].slice(-32);setPeaks(peakRef.current)}if(state.mediaServicesDidReset)void finish(false)},[state.durationMillis,state.metering,state.mediaServicesDidReset,finish])
 useEffect(()=>{if(playback.didJustFinish&&lease.current!==null&&!recordingRef.current){const token=lease.current;lease.current=null;player.pause();void player.seekTo(0);void voiceAudioCoordinator.release(token)}},[playback.didJustFinish,player])
 const cleanup=useRef(()=>{});useLayoutEffect(()=>{cleanup.current=()=>{active.current=false;void finish(false)}},[finish])
 useEffect(()=>{active.current=true;return()=>cleanup.current()},[])
 useFocusEffect(useCallback(()=>()=>{void finish(false)},[finish]))
 useEffect(()=>{const sub=AppState.addEventListener('change',s=>{if(s!=='active')void finish(true)});return()=>sub.remove()},[finish])
 const start=async()=>{
  if(disabled||busyRef.current||recordingRef.current||!permission.seconds)return
  setError('');busyRef.current=true;setBusy(true)
  try{await finish(false);let access=await AudioModule.getRecordingPermissionsAsync();if(!access.granted&&access.canAskAgain)access=await AudioModule.requestRecordingPermissionsAsync()
   if(!active.current)return
   if(!access.granted){setDenied(true);setError('請允許麥克風權限');return}
   setDenied(false);lease.current=await voiceAudioCoordinator.claim(()=>stopOnly(true));if(!active.current){await finish(false);return}
   await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true,shouldPlayInBackground:false});await recorder.prepareToRecordAsync();if(!active.current){await finish(false);return}
   duration.current=0;peakRef.current=[];setPeaks([]);recordingRef.current=true;setRecording(true);recorder.record({forDuration:Math.max(1,permission.seconds-0.15)});timer.current=setTimeout(()=>void finish(true),permission.seconds*1000)
  }catch{setError('錄音啟動失敗，請稍後再試');await finish(false)}
  finally{busyRef.current=false;if(active.current)setBusy(false)}
 }
 const preview=async()=>{if(!draft||draft.ownerKey!==ownerKey||recording||busy)return;if(playback.playing){await finish(false);return}try{await finish(false);lease.current=await voiceAudioCoordinator.claim(()=>{player.pause()});await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true,shouldPlayInBackground:false});player.replace({uri:draft.uri});player.play()}catch{setError('無法播放錄音');await finish(false)}}
 const shown=recording?peaks:draft?.peaks??[]
 if(!permission.seconds)return <View style={styles.box}><Text style={{color:theme.colors.text,fontWeight:'700'}}>{permission.penalty?.active?'語音權限已暫停':'語音權限尚未解鎖'}</Text><Text style={{color:theme.colors.textMuted}}>註冊 {permission.registeredDays} 天 · 最長連續掛號 {permission.historicalLongestCheckin} 天 · 每日任務 {permission.dailyTaskStreak} 天</Text>{permission.recoveryRequired>0?<Text style={{color:theme.colors.textMuted}}>恢復進度 {permission.recoveryProgress}/{permission.recoveryRequired} 天</Text>:null}<VoiceAction label="關閉" onPress={onClose} disabled={disabled}/></View>
 return <View style={[styles.box,{borderColor:theme.colors.border}]}><Text style={{color:theme.colors.textMuted,fontSize:12}}>語音上限 {permission.seconds} 秒{recording?' · '+Math.floor(state.durationMillis/1000)+'秒 / 剩餘 '+Math.max(0,permission.seconds-Math.floor(state.durationMillis/1000))+'秒':draft?' · '+(draft.durationMs/1000).toFixed(1)+'秒':''}</Text><View style={styles.wave}>{shown.map((v,i)=><View key={i} style={{width:3,height:Math.max(2,v*28),backgroundColor:theme.colors.accent,borderRadius:1}}/>)}</View><View style={styles.actions}><VoiceAction label={recording?"結束錄音":draft?"重新錄音":"開始錄音"} onPress={()=>recording?void finish(true):void start()} disabled={busy||disabled}/>{draft&&!recording?<VoiceAction label={playback.playing?"暫停":"試聽"} onPress={()=>void preview()} disabled={busy||disabled}/>:null}{draft&&!recording?<VoiceAction label="刪除" onPress={()=>{void finish(false);discardVoiceDraft(draft);onDraft(null)}} disabled={busy||disabled}/>:null}<VoiceAction label="關閉" onPress={()=>{void finish(false);onClose()}} disabled={busy||disabled}/></View>{error?<Text style={{color:theme.colors.danger,fontSize:12}}>{error}</Text>:null}{denied?<VoiceAction label="前往權限設定" onPress={()=>void Linking.openSettings()}/>:null}</View>
}
function VoiceAction({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){const theme=useAppTheme();return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.action,{borderColor:theme.colors.border,opacity:disabled?.5:1}]}><Text style={{color:theme.colors.text,fontSize:12}}>{label}</Text></Pressable>}
const styles=StyleSheet.create({box:{padding:7,gap:5,borderTopWidth:StyleSheet.hairlineWidth},wave:{height:28,flexDirection:'row',gap:2,alignItems:'center'},actions:{flexDirection:'row',flexWrap:'wrap',gap:5},action:{minHeight:34,borderWidth:1,borderRadius:5,paddingHorizontal:8,alignItems:'center',justifyContent:'center'}})
