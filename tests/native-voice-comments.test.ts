import assert from 'node:assert/strict'
import test from 'node:test'
import {ApiClient,type ApiRequestOptions} from '../src/api/client'
import {createVoiceCommentApi,parseVoiceMetadata,parseVoicePermission,resolveVoiceSource} from '../src/api/voice-comments'

const metadata={resourceId:'voice_1',durationMs:1250,waveform:Array(80).fill(127),hasAudibleSignal:true}
test('native voice metadata and playback source stay same-origin and account bound',()=>{
 assert.deepEqual(parseVoiceMetadata(metadata),metadata)
 assert.throws(()=>parseVoiceMetadata({...metadata,durationMs:60001}))
 assert.throws(()=>parseVoiceMetadata({...metadata,waveform:[1,2]}))
 assert.equal(resolveVoiceSource('https://elsewhere.invalid/a','https://ecfc.fans','token'),null)
 assert.equal(resolveVoiceSource('voice_1','http://ecfc.fans','token'),null)
 assert.equal(resolveVoiceSource('voice_1','https://ecfc.fans',null),null)
 assert.deepEqual(resolveVoiceSource('voice_1','https://ecfc.fans','fixture-only'),{uri:'https://ecfc.fans/api/voice-comment/audio/voice_1',headers:{Authorization:'Bearer fixture-only'}})
})
test('voice upload uses original byte buffer, user-bound request and idempotency key',async()=>{
 const calls:{path:string;options:ApiRequestOptions}[]=[]
 const fake={get:async<T>()=>({} as T),post:async<T>()=>({} as T),request:async<T>(path:string,options:ApiRequestOptions)=>{calls.push({path,options});return {ok:true,data:metadata} as T}}
 const bytes=new Uint8Array([1,2,3,4]).buffer
 assert.deepEqual(await createVoiceCommentApi(fake).upload('post_1','request_1',bytes),metadata)
 assert.equal(calls[0].path,'/api/voice-comment/upload?postId=post_1&requestKey=request_1')
 assert.equal(calls[0].options.authenticated,true);assert.equal(calls[0].options.rawVoiceBody,bytes)
 const client=new ApiClient('https://ecfc.fans')
 await assert.rejects(client.request('/api/other',{method:'POST',authenticated:true,rawVoiceBody:bytes}),/語音上傳資料無效/)
})

test('voice audio leases transfer once and user music operations revoke old resume',async()=>{
 const {createVoiceAudioCoordinator}=await import('../src/lib/voice-audio-coordinator')
 const c=createVoiceAudioCoordinator();const calls:string[]=[]
 c.registerMusic({suspend:async()=>{calls.push('pause-music');return ()=>{calls.push('resume-music')}}})
 const a=await c.claim(()=>{calls.push('stop-a')})
 const b=await c.claim(()=>{calls.push('stop-b')})
 await c.release(a);await c.release(b)
 assert.deepEqual(calls,['pause-music','stop-a','resume-music'])
 const d=await c.claim(()=>{calls.push('stop-d')})
 await c.userMusicAction();await c.release(d)
 assert.deepEqual(calls,['pause-music','stop-a','resume-music','pause-music','stop-d'])
})


test('permission details retain actual history, recovery and sanctions from the server',()=>{
 const base={enabled:true,seconds:15,historicalMaxSeconds:60,longQualificationSeconds:60,registeredDays:200,historicalLongestCheckin:120,dailyTaskStreak:2,taskStreakExact:true,historyEvidence:'VERIFIED',advancedEverEarned:true,advancedActive:false,unrepairedDays:1,recoveryRequired:3,recoveryProgress:2,recoveryRemaining:1,syncing:false,globallyBlocked:false,adminExempt:false,audioMaxBytes:5*1024*1024,firstAdvancedDays:15,nestedReplyEnabled:true,textWithVoiceEnabled:true,penalty:null,stages:[{seconds:15,registrationDays:15,checkinDays:10},{seconds:30,registrationDays:60,checkinDays:10},{seconds:45,registrationDays:100,checkinDays:90},{seconds:60,registrationDays:150,checkinDays:120}]}
 const v=parseVoicePermission({ok:true,data:base});assert.equal(v.seconds,15);assert.equal(v.historicalMaxSeconds,60);assert.equal(v.recoveryRemaining,1);assert.equal(v.stages.length,4)
 const sanction={permanent:true,startsAt:'2026-01-01T00:00:00.000Z',endsAt:null,effectiveViolationCount:4,reason:'fixture',active:true}
 const p=parseVoicePermission({ok:true,data:{...base,seconds:0,penalty:sanction}});assert.deepEqual(p.penalty,sanction);assert.equal(p.seconds,0)
 assert.throws(()=>parseVoicePermission({ok:true,data:{...base,seconds:61}}))
})


test('deck and EasMusic share a serial voice lease and do not resume two sources',async()=>{
 const {createVoiceAudioCoordinator}=await import('../src/lib/voice-audio-coordinator')
 const c=createVoiceAudioCoordinator();const calls:string[]=[];let eas=true,deck=false
 c.registerMusic({suspend:async reason=>{if(!eas)return null;eas=false;calls.push('eas:'+reason);return ()=>{eas=true;calls.push('resume-eas')}}})
 const unregister=c.registerMusic({suspend:async reason=>{if(!deck)return null;deck=false;calls.push('deck:'+reason);return ()=>{deck=true;calls.push('resume-deck')}}},'deck')
 await c.startMusic('deck');deck=true
 const one=await c.claim(()=>{calls.push('stop-voice')});assert.equal(deck,false);assert.equal(eas,false)
 await c.release(one);assert.equal(deck,true);assert.equal(eas,false)
 const two=await c.claim(()=>{calls.push('stop-voice2')});c.cancelMusicResume('deck');await c.release(two);assert.equal(deck,false)
 deck=true;const three=await c.claim(()=>{calls.push('stop-voice3')});unregister();await c.release(three);assert.equal(deck,false);assert.equal(eas,false)
 assert.deepEqual(calls,['eas:other-music','deck:voice','resume-deck','deck:voice','deck:voice'])
})


test('a deck registered during a voice lease is suspended before its initial play and may resume only after release',async()=>{
 const {createVoiceAudioCoordinator}=await import('../src/lib/voice-audio-coordinator');const c=createVoiceAudioCoordinator();let resumed=0,suspended=0
 const lease=await c.claim(()=>{});assert.equal(c.isVoiceActive(),true)
 c.registerMusic({suspend:async()=>{suspended++;return ()=>{resumed++}}},'deck')
 await c.release(lease);assert.equal(suspended,1);assert.equal(resumed,1);assert.equal(c.isVoiceActive(),false)
})

// Cross-feature integration: reminder deferral remains tied to the focused composer,
// including recording and a retained preview draft even if its panel is collapsed.
test('post detail defers material reminders during voice composer activity', async()=>{
 const {readFileSync}=await import('node:fs')
 const source=readFileSync(new URL('../app/post/[postId].tsx',import.meta.url),'utf8')
 const guard=source.match(/const reminderBlocked=Boolean\(([^\n]+)\)/)?.[1]??''
 for(const state of ['composerExpanded','sending','voiceOpen','voiceDraft','voiceRecordingBusy'])assert.ok(guard.split('||').includes(state),state)
 assert.match(source,/useFocusEffect\(useCallback\(\(\)=>reminderBlocked\?acquireNativePopupBlocker\(\):undefined,\[reminderBlocked\]\)\)/)
})

test('Chameleon upload retains source bound, immutable effect metadata and exact WAV bytes',async()=>{
 const calls:{path:string;options:ApiRequestOptions}[]=[]
 const selected={id:'alien',version:2,name:'阿怪'}
 const fake={get:async<T>()=>({} as T),post:async<T>()=>({} as T),request:async<T>(path:string,options:ApiRequestOptions)=>{calls.push({path,options});return {ok:true,data:{...metadata,effect:selected}} as T}}
 const bytes=new Uint8Array([82,73,70,70]).buffer
 const api=createVoiceCommentApi(fake)
 assert.deepEqual(await api.upload('post_1','request_1',bytes,{effectId:'alien',effectVersion:2,sourceMs:14000}),{...metadata,effect:selected})
 assert.equal(calls[0].path,'/api/voice-comment/upload?postId=post_1&requestKey=request_1&effectId=alien&effectVersion=2&sourceMs=14000')
 assert.equal(calls[0].options.rawVoiceMime,'audio/wav');assert.equal(calls[0].options.rawVoiceBody,bytes)
 await assert.rejects(api.upload('post_1','request_2',bytes,{effectId:'alien',effectVersion:2,sourceMs:61000}))
 const client=new ApiClient('https://ecfc.fans')
 await assert.rejects(client.request('/api/voice-comment/upload?postId=post_1',{method:'POST',authenticated:true,rawVoiceBody:bytes,rawVoiceMime:'audio/wav'}))
 assert.deepEqual(parseVoiceMetadata({...metadata,effect:{id:'alien',version:0,name:'阿怪'}}),metadata)
})
test('native Chameleon catalog keeps historical unlocks but current duration stays independent',async()=>{
 const {DEFAULT_CHAMELEON_POLICY,chameleonEffectUnlocked,planChameleonLength}=await import('../src/lib/voice-chameleon-policy')
 const effects=DEFAULT_CHAMELEON_POLICY.effects
 assert.deepEqual([15,30,45,60].map(n=>effects.filter(e=>chameleonEffectUnlocked(e,n,false)).length),[3,5,7,8])
 assert.equal(effects.filter(e=>chameleonEffectUnlocked(e,15,true)).length,8)
 assert.equal(planChameleonLength(15*24000,15,effects.find(e=>e.id==='alien')!.params).durationMs,8824)
 assert.equal(effects.find(e=>e.id==='alien')!.version,2)
 assert.equal(effects.find(e=>e.id==='little-child')!.params.speed,1.3)
 assert.equal(planChameleonLength(13*24000,15,effects.find(e=>e.id==='little-child')!.params).durationMs,10000)
 assert.equal(planChameleonLength(15*24000,15,effects.find(e=>e.id==='superman')!.params).durationMs,15000)
 assert.throws(()=>planChameleonLength(16*24000,15,effects.find(e=>e.id==='alien')!.params))
})
