import assert from 'node:assert/strict'
import test from 'node:test'
import {ApiClient,type ApiRequestOptions} from '../src/api/client'
import {createVoiceCommentApi,parseVoiceMetadata,resolveVoiceSource} from '../src/api/voice-comments'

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
 const calls:Array<{path:string;options:ApiRequestOptions}>=[]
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
