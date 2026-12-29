import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { ApiClient, ApiError } from '@/src/api/client'

const paths=['/api/uploads/profile-image','/api/uploads/content-image','/api/uploads/feedback-image','/api/uploads/topic-activity-image','/api/media/live-photo','/api/music/live/attendance/fixture-id/photos','/api/voice-comment/upload?postId=fixture&requestKey=audio-1']
test('all authenticated upload responses from replaced sessions fail closed even if transport ignores abort',async()=>{
  const client=new ApiClient('https://api.example.test')
  client.configureAuthSession({getRefreshToken:async()=>null,saveRefreshToken:async()=>undefined,clearRefreshToken:async()=>undefined,refresh:async()=>{throw Error('unexpected refresh')}})
  const original=globalThis.fetch
  const seen:string[]=[]
  try {
    for(const path of paths){
      client.setAccessToken('account-a')
      let release!:()=>void
      const responseReady=new Promise<void>(resolve=>{release=resolve})
      let entered!:()=>void
      const started=new Promise<void>(resolve=>{entered=resolve})
      globalThis.fetch=async(_url,init)=>{
        const hdr=new Headers(init?.headers)
        seen.push(hdr.get('authorization')||'')
        if(hdr.get('authorization')==='Bearer account-a'){
          return {ok:true,status:200,headers:new Headers({'content-type':'application/json'}),text:async()=>{entered();await responseReady;return '{"url":"old-account-a-private"}'}} as Response
        }
        return new Response('{"url":"current-account-b"}',{status:200})
      }
      const form=new FormData();form.set('file',new Blob(['fixture']), 'file.png')
      const upload=()=>path.includes('/voice-comment/upload?')?client.request<{url:string}>(path,{method:'POST',authenticated:true,rawVoiceBody:new Uint8Array([1]).buffer,rawVoiceMime:'audio/mp4'}):client.post<{url:string}>(path,form,{authenticated:true})
      const old=upload().then(value=>({value}),error=>({error}))
      await started
      client.setAccessToken('account-b')
      release()
      const result=await old
      assert.ok('error' in result&&result.error instanceof ApiError&&result.error.code==='STALE_AUTH_SESSION',path)
      assert.deepEqual(await upload(),{url:'current-account-b'})
    }
    assert.equal(seen.length,14)
    for(let i=0;i<seen.length;i+=2)assert.deepEqual(seen.slice(i,i+2),['Bearer account-a','Bearer account-b'])
  } finally {globalThis.fetch=original}
})

test('profile editor binds picker and save to the mounted account generation',()=>{
  const src=readFileSync('app/profile-edit.tsx','utf8')
  const picker=readFileSync('src/lib/profile-image-picker.ts','utf8')
  const profile=readFileSync('src/components/FullProfileV7View.tsx','utf8')
  const actions=readFileSync('src/components/useProfileAvatarActions.ts','utf8')
  assert.match(src,/ProfileEditAccount key=\{JSON\.stringify\(\[user\?\.id, sessionGeneration\]\)\}/)
  assert.match(src,/const \[ownerGeneration\] = useState\(\(\) => apiClient\.getSessionGeneration\(\)\)/)
  assert.match(picker,/await ImagePicker\.launchImageLibraryAsync[\s\S]*if \(!isCurrent\(\) \|\| selection\.canceled/)
  assert.match(picker,/if \(!isCurrent\(\)\) return null\s+const response = await profileApi\.uploadProfileImage\(form\)\s+return isCurrent\(\) \? response\.url : null/)
  assert.match(src,/await pickAndUploadProfileImage\(kind, isCurrent/)
  assert.match(profile,/onAvatarPress=\{isSelf && profileMatchesCurrentTarget \? openAvatarActions : undefined\}/)
  assert.match(actions,/pickAndUploadProfileImage\('avatar', isCurrent/ )
})
