import {createContext,useCallback,useContext,useEffect,useLayoutEffect,useRef,useState,type PropsWithChildren} from 'react'
import {AppState,Modal,Pressable,StyleSheet,Text,TextInput,View} from 'react-native'
import {setAudioModeAsync,useAudioPlayer,useAudioPlayerStatus} from 'expo-audio'
import {useFocusEffect} from 'expo-router'
import * as Crypto from 'expo-crypto'
import {apiClient} from '@/src/api/client'
import {useAuth} from '@/src/auth/AuthProvider'
import {useAppTheme} from '@/src/theme'
import {currentVoiceSource,parseVoiceMetadata,voiceCommentApi,type VoiceMetadata,type VoiceReportReason} from '@/src/api/voice-comments'
import {voiceAudioCoordinator} from '@/src/lib/voice-audio-coordinator'
type Playback={resourceId:string|null;playing:boolean;time:number;rate:number;toggle:(voice:VoiceMetadata)=>void;seek:(time:number)=>void;cycle:()=>void}
const VoiceContext=createContext<Playback|null>(null)
export function VoicePlaybackProvider({children}:PropsWithChildren){
 const player=useAudioPlayer(null,{updateInterval:160}),status=useAudioPlayerStatus(player),{user,sessionGeneration}=useAuth()
 const [resourceId,setResourceId]=useState<string|null>(null),[rate,setRate]=useState(1)
 const lease=useRef<number|null>(null),epoch=useRef(0),activeId=useRef<string|null>(null),playEvent=useRef<{resourceId:string;requestKey:string;identity:string}|null>(null),owner=useRef(user?.id+':'+sessionGeneration),playing=useRef(false)
 useLayoutEffect(()=>{owner.current=user?.id+':'+sessionGeneration;playing.current=status.playing},[user?.id,sessionGeneration,status.playing])
 const stopOnly=useCallback(()=>{epoch.current++;activeId.current=null;playEvent.current=null;player.pause();player.replace(null);setResourceId(null)},[player])
 const stop=useCallback(async()=>{const t=lease.current;lease.current=null;stopOnly();if(t!==null)await voiceAudioCoordinator.release(t)},[stopOnly])
 useFocusEffect(useCallback(()=>()=>{void stop()},[stop]))
 useEffect(()=>()=>{void stop()},[user?.id,sessionGeneration,stop])
 useEffect(()=>{const sub=AppState.addEventListener('change',s=>{if(s!=='active')void stop()});return()=>sub.remove()},[stop])
 useEffect(()=>{const event=playEvent.current;if(event&&status.playing&&status.currentTime>0.15&&event.identity===owner.current&&event.resourceId===activeId.current){playEvent.current=null;void voiceCommentApi.played(event.resourceId,event.requestKey).catch(()=>{})}},[status.playing,status.currentTime])
 useEffect(()=>{if(status.didJustFinish&&lease.current!==null)void stop()},[status.didJustFinish,stop])
 const toggle=useCallback(async(voice:VoiceMetadata)=>{
  const same=activeId.current===voice.resourceId
  if(same&&playing.current){const t=lease.current;lease.current=null;player.pause();if(t!==null)await voiceAudioCoordinator.release(t);return}
  const serial=++epoch.current,identity=owner.current,apiGeneration=apiClient.getSessionGeneration()
  const source=currentVoiceSource(voice.resourceId);if(!source)return
  const token=await voiceAudioCoordinator.claim(()=>{
   player.pause();if(epoch.current===serial)player.replace(null)
   if(epoch.current===serial){epoch.current++;activeId.current=null;playEvent.current=null;lease.current=null;setResourceId(null)}
  })
  if(epoch.current!==serial||owner.current!==identity||apiClient.getSessionGeneration()!==apiGeneration){await voiceAudioCoordinator.release(token);return}
  lease.current=token
  await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true,shouldPlayInBackground:false})
  if(epoch.current!==serial||owner.current!==identity){await stop();return}
  if(!same){activeId.current=voice.resourceId;setResourceId(voice.resourceId);setRate(1);player.replace(source);player.setPlaybackRate(1);playEvent.current={resourceId:voice.resourceId,requestKey:Crypto.randomUUID(),identity}}
  player.play()
 },[player,stop])
 return <VoiceContext.Provider value={{resourceId,playing:status.playing,time:status.currentTime,rate,toggle:v=>void toggle(v).catch(()=>stop()),seek:t=>void player.seekTo(t),cycle:()=>{const n=rate===1?1.5:rate===1.5?2:1;setRate(n);player.setPlaybackRate(n)}}}>{children}</VoiceContext.Provider>
}
const reasons:[VoiceReportReason,string][]=[['ABUSE','辱罵、人身攻擊'],['SEXUAL','色情、低俗內容'],['SPAM','廣告及垃圾信息'],['HARASSMENT','騷擾、威脅他人'],['PRIVACY','洩露他人私隱'],['OTHER','其他違規內容']]
export function VoiceCommentPlayer({voice,canReport=true}:{voice:VoiceMetadata;canReport?:boolean}){
 const player=useContext(VoiceContext),theme=useAppTheme(),[reportOpen,setReportOpen]=useState(false),[reason,setReason]=useState<VoiceReportReason|null>(null),[description,setDescription]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[waveWidth,setWaveWidth]=useState(0),[scrubbing,setScrubbing]=useState<number|null>(null)
 const seekFraction=(x:number,width:number)=>Math.max(0,Math.min(1,x/Math.max(1,width)))
 let verified:VoiceMetadata;try{verified=parseVoiceMetadata(voice)}catch{return null}if(!player)return null
 const current=player.resourceId===verified.resourceId,seconds=verified.durationMs/1000,fraction=current?(scrubbing??Math.max(0,Math.min(1,player.time/seconds))):0
 const bins=verified.waveform.filter((_,i)=>i%4===0)
 const submit=async()=>{if(!reason||busy)return;setBusy(true);try{await voiceCommentApi.report(verified.resourceId,reason,description.trim());setReportOpen(false);setReason(null);setDescription('');setNotice('已收到你的舉報，醫務部將進行審核。')}catch{setNotice('舉報未能完成，請稍後再試')}finally{setBusy(false)}}
 return <View style={[styles.box,{borderColor:theme.colors.border}]}><View style={styles.row}><Pressable accessibilityRole="button" accessibilityLabel={current&&player.playing?'暫停語音':'播放語音'} onPress={()=>player.toggle(verified)} style={styles.button}><Text style={{color:theme.colors.accent,fontSize:18}}>{current&&player.playing?'Ⅱ':'▶'}</Text></Pressable><View style={styles.wave} onLayout={e=>setWaveWidth(e.nativeEvent.layout.width)} accessible accessibilityRole="adjustable" accessibilityLabel="語音播放進度" accessibilityValue={{min:0,max:Math.ceil(seconds),now:Math.floor(fraction*seconds)}} accessibilityActions={[{name:"increment"},{name:"decrement"}]} onAccessibilityAction={e=>{if(current)player.seek(Math.max(0,Math.min(seconds,player.time+(e.nativeEvent.actionName==="increment"?5:-5))))}} onStartShouldSetResponder={()=>current} onMoveShouldSetResponder={()=>current} onResponderGrant={e=>setScrubbing(seekFraction(e.nativeEvent.locationX,waveWidth))} onResponderMove={e=>setScrubbing(seekFraction(e.nativeEvent.locationX,waveWidth))} onResponderRelease={e=>{if(current)player.seek(seekFraction(e.nativeEvent.locationX,waveWidth)*seconds);setScrubbing(null)}} onResponderTerminate={()=>setScrubbing(null)}>{bins.map((height,i)=><View pointerEvents="none" key={i} style={styles.segment}><View style={{width:3,height:Math.max(2,28*height/255),backgroundColor:i/bins.length<fraction?theme.colors.accent:theme.colors.textMuted,borderRadius:2}}/></View>)}</View><Text style={{fontSize:12,color:theme.colors.textMuted}}>{Math.ceil(current?Math.max(0,seconds-player.time):seconds)}″</Text>{verified.effect?<Text numberOfLines={1} style={{fontSize:10,color:theme.colors.textMuted,maxWidth:72}}>{verified.effect.name}</Text>:null}{current?<Pressable style={styles.button} onPress={player.cycle}><Text style={{color:theme.colors.accent,fontSize:12}}>{player.rate}×</Text></Pressable>:null}</View>{canReport?<Pressable onPress={()=>{setReportOpen(true);setNotice('')}}><Text style={{color:theme.colors.textMuted,fontSize:11}}>舉報語音</Text></Pressable>:null}{notice?<Text accessibilityLiveRegion="polite" style={{color:theme.colors.textMuted,fontSize:11}}>{notice}</Text>:null}<Modal visible={reportOpen} transparent animationType="fade" onRequestClose={()=>{if(!busy)setReportOpen(false)}}><View style={styles.overlay}><View style={[styles.report,{backgroundColor:theme.colors.surface}]}><Text style={{color:theme.colors.text,fontWeight:'700'}}>舉報語音</Text>{reasons.map(([key,label])=><Pressable key={key} onPress={()=>setReason(key)} disabled={busy} style={styles.button}><Text style={{color:reason===key?theme.colors.accent:theme.colors.text}}>{reason===key?'✓ ':''}{label}</Text></Pressable>)}<TextInput value={description} onChangeText={setDescription} maxLength={500} multiline placeholder="補充說明（選填）" placeholderTextColor={theme.colors.textMuted} style={{color:theme.colors.text,borderColor:theme.colors.border,borderWidth:1,padding:8}}/><View style={styles.row}><Pressable disabled={busy} onPress={()=>setReportOpen(false)} style={styles.button}><Text style={{color:theme.colors.text}}>取消</Text></Pressable><Pressable disabled={!reason||busy} onPress={()=>void submit()} style={styles.button}><Text style={{color:theme.colors.accent,opacity:!reason||busy ? .5 : 1}}>提交舉報</Text></Pressable></View></View></View></Modal></View>
}
const styles=StyleSheet.create({box:{borderWidth:1,borderRadius:6,padding:6,alignSelf:'flex-start',maxWidth:'100%',gap:2},row:{flexDirection:'row',alignItems:'center',gap:5},button:{minHeight:34,minWidth:30,justifyContent:'center'},wave:{flexDirection:'row',width:112,maxWidth:135,height:32,alignItems:'center'},segment:{flex:1,minWidth:4,alignItems:'center',height:32,justifyContent:'center'},overlay:{flex:1,backgroundColor:'#0008',alignItems:'center',justifyContent:'center',padding:20},report:{padding:15,gap:4,width:'100%',maxWidth:420,borderRadius:8}})
