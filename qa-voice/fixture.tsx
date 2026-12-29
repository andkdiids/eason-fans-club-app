import {useCallback,useEffect,useRef,useState} from 'react'
import {Pressable,SafeAreaView,ScrollView,Text,View} from 'react-native'
import {requireOptionalNativeModule} from 'expo'
import {File,Paths} from 'expo-file-system'
import * as Crypto from 'expo-crypto'
import {VoiceCommentRecorder,discardVoiceDraft,type VoiceDraft} from '@/src/components/VoiceCommentRecorder'
import {DEFAULT_CHAMELEON_POLICY} from '@/src/lib/voice-chameleon-policy'
import {parseVoicePermission} from '@/src/api/voice-comments'
import {apiClient} from '@/src/api/client'
import {useAppTheme} from '@/src/theme'
import samples from './samples.json'

type Result={uri:string;durationMs:number;sourceMs:number;waveform:number[]}
type Module={render(uri:string,requestId:string,p:string,seconds:number):Promise<Result>;cancel(id:string):Promise<void>}
const mod=requireOptionalNativeModule<Module>('EcfcVoiceChameleon')
const owner='qa:1:post_fixture'
apiClient.request=async()=>{throw Error('PRODUCTION_DISABLED_IN_QA')}
const effects=DEFAULT_CHAMELEON_POLICY.effects
const permission=parseVoicePermission({ok:true,data:{enabled:true,seconds:15,historicalMaxSeconds:60,longQualificationSeconds:60,registeredDays:200,historicalLongestCheckin:120,dailyTaskStreak:2,taskStreakExact:true,historyEvidence:'VERIFIED',advancedEverEarned:true,advancedActive:false,unrepairedDays:0,recoveryRequired:0,recoveryProgress:0,recoveryRemaining:0,syncing:false,globallyBlocked:false,adminExempt:false,audioMaxBytes:5242880,firstAdvancedDays:15,nestedReplyEnabled:true,textWithVoiceEnabled:true,penalty:null,stages:[{seconds:15,registrationDays:15,checkinDays:10},{seconds:30,registrationDays:60,checkinDays:10},{seconds:45,registrationDays:100,checkinDays:90},{seconds:60,registrationDays:150,checkinDays:120}],chameleon:{enabled:true,effects:effects.map(e=>({...e,unlocked:true}))}}})
function fileFor(key:keyof typeof samples){
 const f=new File(Paths.cache,'voiceqa-'+key+'.m4a')
 if(f.exists)f.delete()
 f.create(); f.write(Uint8Array.from(atob(samples[key]),c=>c.charCodeAt(0)))
 return f
}
async function exportFile(source:File,name:string){const out=new File(Paths.document,name);if(out.exists)out.delete();await source.copy(out);if(!out.exists||out.size!==source.size)throw Error("QA_EXPORT_SIZE:"+name);return out}
function saveJson(name:string,obj:unknown){const f=new File(Paths.document,name);if(f.exists)f.delete();f.create();f.write(JSON.stringify(obj))}
export default function VoiceQA(){
 const theme=useAppTheme()
 const [phase,setPhase]=useState('QA_DSP_RUNNING'),[draft,setDraft]=useState<VoiceDraft|null>(null),[busy,setBusy]=useState(false),[visible,setVisible]=useState(true)
 const done=useRef(false),draftRef=useRef<VoiceDraft|null>(null)
 const update=useCallback((next:VoiceDraft|null)=>{draftRef.current=next;setDraft(next)},[])
 const close=useCallback(()=>{setVisible(false)},[])
 const seed=useCallback(()=>{discardVoiceDraft(draftRef.current);const f=fileFor('cmn15');update({uri:f.uri,requestKey:Crypto.randomUUID(),durationMs:14400,peaks:[],ownerKey:owner});setVisible(true)},[update])
 useEffect(()=>{
  if(done.current)return;done.current=true
  void(async()=>{try{
   if(!mod)throw Error('NATIVE_MODULE_MISSING')
   const rows=[]
   for(const key of Object.keys(samples) as (keyof typeof samples)[]){
    const cap=key.endsWith('15')?15:60,source=fileFor(key),before=await source.base64()
    await exportFile(source,key+'-original.m4a')
    for(const e of effects.filter(e=>e.id!=='original')){
     const start=Date.now(),r=await mod.render(source.uri,Crypto.randomUUID(),JSON.stringify(e.params),cap),ms=Date.now()-start
     const file=new File(r.uri)
     if(!file.exists||!file.size||r.durationMs<1000||r.durationMs>cap*1000||r.sourceMs<1000||r.sourceMs>cap*1000||r.waveform.length!==40||r.waveform.some(n=>!Number.isFinite(n)||n<0||n>1))throw Error('BAD_NATIVE_RESULT:'+key+':'+e.id)
     if(e.id==='alien'&&r.durationMs>r.sourceMs*.64)throw Error('ALIEN_NOT_FAST')
     if(e.id==='little-child'&&r.durationMs>r.sourceMs*.82)throw Error('CHILD_NOT_FAST')
     if(e.params.keepDuration&&Math.abs(r.durationMs-r.sourceMs)>2)throw Error('DURATION_MISMATCH')
     await exportFile(file,key+'-'+e.id+'.wav');file.delete()
     rows.push({key,effect:e.id,sourceMs:r.sourceMs,durationMs:r.durationMs,processingMs:ms,waveform:r.waveform})
    }
    if(await source.base64()!==before)throw Error('SOURCE_MUTATED')
    source.delete()
   }
   // Reject long source, even if the requested effect is faster.
   const tooLong=fileFor('cmn60')
   let denied=false
   try{const result=await mod.render(tooLong.uri,Crypto.randomUUID(),JSON.stringify(effects.find(e=>e.id==='alien')!.params),15);new File(result.uri).delete()}catch{denied=true}
   tooLong.delete();if(!denied)throw Error('SOURCE_LIMIT_BYPASS')
   let deniedPath=false;try{await mod.render('file:///data/local/tmp/forbidden.m4a',Crypto.randomUUID(),JSON.stringify(effects[0].params),15)}catch{deniedPath=true}
   if(!deniedPath)throw Error('PATH_BYPASS')
   saveJson('dsp-result.json',{rows,sourceLimitRejected:denied,pathRejected:deniedPath,fixture:'offline synthesized speech',count:rows.length})
   seed();setPhase('QA_DSP_PASS')
  }catch(e){saveJson('dsp-result.json',{error:String(e)});setPhase('QA_DSP_FAIL:'+String(e))}})()
 },[seed])
 return <SafeAreaView style={{flex:1,backgroundColor:theme.colors.background}}><ScrollView contentContainerStyle={{padding:10,gap:6}}>
 <Text accessibilityLabel={phase} style={{color:theme.colors.text}}>{phase}</Text>
 <Text accessibilityLabel={'QA_DRAFT_'+(draft?.effect?.effectId??(draft?'original':'none'))} style={{color:theme.colors.text}}>{'QA_DRAFT_'+(draft?.effect?.effectId??(draft?'original':'none'))}</Text>
 <Text style={{color:theme.colors.text}}>{busy?'QA_BUSY':'QA_IDLE'}</Text>
 <Pressable accessibilityLabel="QA_SEED" onPress={seed}><Text style={{color:theme.colors.accent}}>QA SEED</Text></Pressable>
 <Pressable accessibilityLabel="QA_EMPTY" onPress={()=>{discardVoiceDraft(draftRef.current);update(null);setVisible(true)}}><Text style={{color:theme.colors.accent}}>QA EMPTY</Text></Pressable>
 {visible&&phase==='QA_DSP_PASS'?<VoiceCommentRecorder permission={permission} ownerKey={owner} draft={draft} onDraft={update} onClose={close} onBusyChange={setBusy} disabled={false}/>:null}
 </ScrollView></SafeAreaView>
}
