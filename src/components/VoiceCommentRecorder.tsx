import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {AppState,Linking,Pressable,Text,View,StyleSheet} from 'react-native'
import {requireOptionalNativeModule} from 'expo'
import {AudioModule,RecordingPresets,setAudioModeAsync,useAudioRecorder,useAudioRecorderState,useAudioPlayer,useAudioPlayerStatus} from 'expo-audio'
import {File} from 'expo-file-system'
import * as Crypto from 'expo-crypto'
import {useFocusEffect} from 'expo-router'
import {useAppTheme} from '@/src/theme'
import {voiceCommentApi,type VoicePermission,type AvailableEffect,type ChameleonChoice} from '@/src/api/voice-comments'
import {voiceAudioCoordinator} from '@/src/lib/voice-audio-coordinator'
import {VoicePermissionDetails} from '@/src/components/VoicePermissionDetails'
import {NativeChameleonIcon,NativeChameleonLock} from '@/src/components/NativeChameleonIcon'

type OriginalVoice={uri:string;durationMs:number;peaks:number[]}
export type VoiceDraft={uri:string;requestKey:string;durationMs:number;peaks:number[];ownerKey:string;original?:OriginalVoice;effect?:ChameleonChoice}
type Rendered={uri:string;durationMs:number;sourceMs:number;waveform:number[]}
type NativeChameleon={render(uri:string,requestId:string,params:string,maxSeconds:number):Promise<Rendered>;cancel(requestId:string):Promise<void>}
const chameleon=requireOptionalNativeModule<NativeChameleon>('EcfcVoiceChameleon')
function unlinkVoice(uri:string|undefined){if(uri?.startsWith('file://'))try{const f=new File(uri);if(f.exists)f.delete()}catch{/* ephemeral cache */}}
const OPTIONS={...RecordingPresets.HIGH_QUALITY,directory:'cache' as const,numberOfChannels:1,sampleRate:24000,bitRate:40000,isMeteringEnabled:true}
export function discardVoiceDraft(draft:VoiceDraft|null){unlinkVoice(draft?.uri);if(draft?.original?.uri!==draft?.uri)unlinkVoice(draft?.original?.uri)}
export function VoiceCommentRecorder({permission,ownerKey,draft,onDraft,onClose,onBusyChange,disabled}:{permission:VoicePermission;ownerKey:string;draft:VoiceDraft|null;onDraft:(v:VoiceDraft|null)=>void;onClose:()=>void;onBusyChange:(busy:boolean)=>void;disabled:boolean}){
 const theme=useAppTheme(),recorder=useAudioRecorder(OPTIONS),state=useAudioRecorderState(recorder,100),player=useAudioPlayer(null,{updateInterval:150}),playback=useAudioPlayerStatus(player)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[denied,setDenied]=useState(false),[recording,setRecording]=useState(false),[peaks,setPeaks]=useState<number[]>([])
 const [chameleonOpen,setChameleonOpen]=useState(false),[processing,setProcessing]=useState(false)
 const active=useRef(true),cleanup=useRef(()=>{})
 useEffect(()=>{active.current=true;return()=>cleanup.current()},[])
 const renderEpoch=useRef(0),renderJob=useRef<string|null>(null),owner=useRef(ownerKey)
 useLayoutEffect(()=>{owner.current=ownerKey},[ownerKey])
 const cancelRender=useCallback(()=>{renderEpoch.current++;const job=renderJob.current;renderJob.current=null;if(job)void chameleon?.cancel(job).catch(()=>{});if(active.current)setProcessing(false)},[])
 const lease=useRef<number|null>(null),recordingRef=useRef(false),busyRef=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null),peakRef=useRef<number[]>([]),duration=useRef(0),draftRef=useRef(draft)
 useLayoutEffect(()=>{draftRef.current=draft},[draft])
 useEffect(()=>{onBusyChange(busy||recording||processing);return()=>onBusyChange(false)},[busy,recording,processing,onBusyChange])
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
 useLayoutEffect(()=>{cleanup.current=()=>{active.current=false;cancelRender();void finish(false)}},[finish,cancelRender])
 useFocusEffect(useCallback(()=>()=>{cancelRender();void finish(false)},[finish,cancelRender]))
 useEffect(()=>{const sub=AppState.addEventListener('change',s=>{if(s!=='active'){cancelRender();void finish(true)}});return()=>sub.remove()},[finish,cancelRender])
 const start=async()=>{
  if(disabled||busyRef.current||recordingRef.current||!permission.seconds)return
  cancelRender();setChameleonOpen(false);setError('');busyRef.current=true;setBusy(true)
  try{await finish(false);let access=await AudioModule.getRecordingPermissionsAsync();if(!access.granted&&access.canAskAgain)access=await AudioModule.requestRecordingPermissionsAsync()
   if(!active.current)return
   if(!access.granted){setDenied(true);setError('請允許麥克風權限');return}
   setDenied(false);lease.current=await voiceAudioCoordinator.claim(()=>stopOnly(true));if(!active.current){await finish(false);return}
   await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true,shouldPlayInBackground:false});await recorder.prepareToRecordAsync();if(!active.current){await finish(false);return}
   duration.current=0;peakRef.current=[];setPeaks([]);recordingRef.current=true;setRecording(true);recorder.record({forDuration:Math.max(1,permission.seconds-0.15)});timer.current=setTimeout(()=>void finish(true),permission.seconds*1000)
  }catch{setError('錄音啟動失敗，請稍後再試');await finish(false)}
  finally{busyRef.current=false;if(active.current)setBusy(false)}
 }
 const preview=async()=>{if(!draft||draft.ownerKey!==ownerKey||recording||busy||processing)return;if(playback.playing){await finish(false);return}try{await finish(false);lease.current=await voiceAudioCoordinator.claim(()=>{player.pause()});await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true,shouldPlayInBackground:false});player.replace({uri:draft.uri});player.play()}catch{setError('無法播放錄音');await finish(false)}}
 const chooseEffect=useCallback(async(effect:AvailableEffect)=>{
  const current=draftRef.current;if(!current||current.ownerKey!==ownerKey||disabled||recordingRef.current||busyRef.current)return
  if(!effect.unlocked){setError('解鎖'+effect.unlockSeconds+'秒語音權限後即可使用。');return}
  cancelRender();setError('');setProcessing(true);const epoch=renderEpoch.current,identity=ownerKey,source=current.original??{uri:current.uri,durationMs:current.durationMs,peaks:current.peaks}
  try{await finish(false)}catch{if(active.current&&epoch===renderEpoch.current){setProcessing(false);setError('未能停止上一段音頻，請重試。')}return}if(!active.current||epoch!==renderEpoch.current||owner.current!==identity)return
  if(effect.id==='original'){if(current.uri!==source.uri)unlinkVoice(current.uri);const next={...source,ownerKey,requestKey:Crypto.randomUUID()};draftRef.current=next;onDraft(next);setProcessing(false);return}
  if(!chameleon){setProcessing(false);setError('此裝置暫不支援變聲，仍可使用原聲。');return}
  const requestId=Crypto.randomUUID(),started=Date.now();renderJob.current=requestId;setProcessing(true)
  let result:Rendered|undefined
  try{result=await chameleon.render(source.uri,requestId,JSON.stringify(effect.params),permission.seconds)
   if(!active.current||epoch!==renderEpoch.current||owner.current!==identity){unlinkVoice(result.uri);return}
   if(typeof result.uri!=='string'||result.durationMs<1000||result.durationMs>permission.seconds*1000||result.sourceMs<1000||result.sourceMs>permission.seconds*1000||!Array.isArray(result.waveform)||result.waveform.length<1||result.waveform.some(v=>!Number.isFinite(v)||v<0||v>1))throw Error('INVALID_EFFECT')
   const next:VoiceDraft={uri:result.uri,requestKey:Crypto.randomUUID(),ownerKey,durationMs:result.durationMs,peaks:result.waveform,original:source,effect:{effectId:effect.id,effectVersion:effect.version,sourceMs:result.sourceMs}}
   if(current.uri!==source.uri&&current.uri!==next.uri)unlinkVoice(current.uri);draftRef.current=next;onDraft(next)
   void voiceCommentApi.processing(requestId,effect,true,Date.now()-started).catch(()=>{})
  }catch{if(result)unlinkVoice(result.uri);if(active.current&&epoch===renderEpoch.current&&owner.current===identity){setError('變聲未完成，可重試或切換原聲。');void voiceCommentApi.processing(requestId,effect,false,Date.now()-started).catch(()=>{})}}
  finally{if(epoch===renderEpoch.current){renderJob.current=null;if(active.current)setProcessing(false)}}
 },[ownerKey,disabled,cancelRender,finish,onDraft,permission.seconds])
 const chosen=draft?.effect?.effectId??'original'
 const shown=recording?peaks:draft?.peaks??[]
 if(!permission.seconds)return <View style={styles.box}><VoicePermissionDetails permission={permission} alwaysOpen/><VoiceAction label="關閉" onPress={onClose} disabled={disabled}/></View>
 return <View style={[styles.box,{borderColor:theme.colors.border}]}><VoicePermissionDetails permission={permission}/><Text style={{color:theme.colors.textMuted,fontSize:12}}>語音上限 {permission.seconds} 秒{recording?' · '+Math.floor(state.durationMillis/1000)+'秒 / 剩餘 '+Math.max(0,permission.seconds-Math.floor(state.durationMillis/1000))+'秒':draft?' · '+(draft.durationMs/1000).toFixed(1)+'秒':''}</Text><View style={styles.wave}>{shown.map((v,i)=><View key={i} style={{width:3,height:Math.max(2,v*28),backgroundColor:theme.colors.accent,borderRadius:1}}/>)}</View><View style={styles.actions}><VoiceAction label={recording?"結束錄音":draft?"重新錄音":"開始錄音"} onPress={()=>recording?void finish(true):void start()} disabled={busy||disabled}/>{draft&&!recording?<VoiceAction label={playback.playing?"暫停":"試聽"} onPress={()=>void preview()} disabled={busy||disabled||processing}/>:null}{draft&&!recording?<VoiceAction label="刪除" onPress={()=>{cancelRender();setChameleonOpen(false);void finish(false);discardVoiceDraft(draft);draftRef.current=null;onDraft(null)}} disabled={busy||disabled}/>:null}<VoiceAction label="關閉" onPress={()=>{cancelRender();void finish(false);onClose()}} disabled={busy||disabled}/></View>{draft&&!recording&&permission.chameleon?.enabled?<><VoiceAction label={chameleonOpen?'變色龍 ▲':'變色龍 ▾'} onPress={()=>{if(chameleonOpen){cancelRender();void finish(false)}setChameleonOpen(v=>!v)}} disabled={busy||disabled}/>{chameleonOpen?<View style={styles.effectGrid}>{permission.chameleon.effects.map(e=><Pressable accessibilityRole="button" accessibilityLabel={e.name} accessibilityState={{selected:chosen===e.id}} key={e.id} onPress={()=>void chooseEffect(e)} disabled={disabled||busy} style={[styles.effect,{borderColor:chosen===e.id?theme.colors.accent:theme.colors.border,opacity:e.unlocked?1:.48}]}><View style={{flexDirection:'row',alignItems:'center',gap:2}}><NativeChameleonIcon icon={e.icon} color={chosen===e.id?theme.colors.accent:theme.colors.text}/>{!e.unlocked?<NativeChameleonLock color={theme.colors.textMuted}/>:null}</View><Text numberOfLines={1} style={{fontSize:11,color:chosen===e.id?theme.colors.accent:theme.colors.text}}>{e.name}</Text></Pressable>)}{processing?<Text accessibilityLiveRegion="polite" style={{fontSize:11,color:theme.colors.textMuted}}>處理中…</Text>:null}</View>:null}</>:null}{error?<Text style={{color:theme.colors.danger,fontSize:12}}>{error}</Text>:null}{denied?<VoiceAction label="前往權限設定" onPress={()=>void Linking.openSettings()}/>:null}</View>
}
function VoiceAction({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){const theme=useAppTheme();return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.action,{borderColor:theme.colors.border,opacity:disabled?.5:1}]}><Text style={{color:theme.colors.text,fontSize:12}}>{label}</Text></Pressable>}
const styles=StyleSheet.create({box:{padding:7,gap:5,borderTopWidth:StyleSheet.hairlineWidth},wave:{height:28,flexDirection:'row',gap:2,alignItems:'center'},actions:{flexDirection:'row',flexWrap:'wrap',gap:5},effectGrid:{flexDirection:'row',flexWrap:'wrap',gap:4},effect:{width:'23%',minHeight:44,borderWidth:1,borderRadius:5,alignItems:'center',justifyContent:'center'},action:{minHeight:34,borderWidth:1,borderRadius:5,paddingHorizontal:8,alignItems:'center',justifyContent:'center'}})
