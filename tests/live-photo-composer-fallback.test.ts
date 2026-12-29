import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

const source = readFileSync(new URL('../app/create-post.tsx', import.meta.url), 'utf8')
const start = source.indexOf('  const uploadOneInternal = async')
const end = source.indexOf('  useLayoutEffect(() => { uploadForDraftRef', start)
assert.ok(start >= 0 && end > start)
const body = ts.transpileModule(source.slice(start,end) + '\nmodule.exports = uploadOneInternal', {
  compilerOptions:{module:ts.ModuleKind.CommonJS},
}).outputText
type NativeFixtureAttachment={id:string;uri:string;name:string;type:string;state:string;live?:unknown;remoteUrl?:string}
const notice='未能讀取實況效果，已自動轉為普通圖片。'

function fixture(status: 'READY'|'FAILED'|'TIMEOUT'|'SWITCH') {
  let apiGeneration = 1
  const live = { requestId:'native-case', videoUri:'cache/clip.mp4', extracted:{coverUri:'cache/cover.heic',videoUri:'cache/clip.mp4'} }
  const input = { id:'p0',uri:'cache/cover.heic', name:'cover.heic',type:'image/heic',state:'ready',live }
  let rows:NativeFixtureAttachment[]=[input, {id:'other',uri:'cache/normal.jpg',name:'normal.jpg',type:'image/jpeg',state:'ready'}]
  const cancelled: string[] = [], cleaned: string[] = [], staticFiles: string[] = [], notices: string[] = []
  const module = {exports: {} as (item:NativeFixtureAttachment)=>Promise<string>}
  class File { readonly size=82; constructor(readonly uri:string) {} }
  class FormData { append(_field:string, file:File) {staticFiles.push(file.uri)} }
  runInNewContext(body,{
    module, File, FormData,
    apiClient:{getSessionGeneration:()=>apiGeneration},
    removedAttachments:{current:new Set()}, uploadingAttachments:{current:new Set()},
    mounted:{current:true},sessionGenerationRef:{current:1},staticLiveNoticeShown:{current:false},
    setAttachments:(fn:(before:NativeFixtureAttachment[])=>NativeFixtureAttachment[])=>{rows=fn(rows)},
    setNotice:(value:string)=>notices.push(value),LIVE_PHOTO_STATIC_NOTICE:notice,MAX_FILE_SIZE:20*1024*1024,
    resolveImageFilename:(name:string)=>name,removeTemporaryFiles:(uris?:string[])=>cleaned.push(...(uris??[])),
    removeExtractedFiles:(uris?:{coverUri:string;videoUri:string})=>cleaned.push(...Object.values(uris??{})),
    withNativeLivePhotoDeadline:async (run:()=>Promise<unknown>)=>run(),
    prepareLivePhotoCover:async()=>({uri:'cache/normalized.jpg',temporaryUris:['cache/normalized.jpg']}),
    getUserFacingErrorMessage:(error:Error)=>error.message,
    livePhotoApi:{
      upload:async()=>{if(status==='SWITCH')apiGeneration++;return {asset:{id:'live-id'}}},
      waitUntilReady:async()=>{if(status!=='READY')throw new Error(status);return {id:'live-id'}},
      cancel:async(id:string)=>cancelled.push(id),
    },
    phase4Api:{uploadContentImage:async()=>({url:'https://fixture.invalid/static.webp'})},
    livePhotoMarker:(id:string)=>'[[live-photo:'+id+']]',
    livePhotoUrl:(id:string)=>'/api/media/live-photo/'+id+'/cover',
  })
  return {input,upload:module.exports,result:()=>({rows,cancelled,cleaned,staticFiles,notices})}
}

test('native publisher uploads original HEIC as ordinary media after failed or timed-out motion, and keeps other selections', async () => {
  for(const outcome of ['FAILED','TIMEOUT'] as const) {
    const f=fixture(outcome)
    assert.equal(await f.upload(f.input),'https://fixture.invalid/static.webp')
    const {rows, cancelled, cleaned, staticFiles, notices}=f.result()
    assert.equal(rows[0].live,undefined)
    assert.equal(rows[0].remoteUrl,'https://fixture.invalid/static.webp')
    assert.equal(rows[1].uri,'cache/normal.jpg')
    assert.deepEqual(cancelled,['live-id'])
    assert.deepEqual(staticFiles,['cache/cover.heic'])
    assert.deepEqual(cleaned,['cache/normalized.jpg','cache/clip.mp4','cache/cover.heic'])
    assert.deepEqual(notices,[notice])
  }
})

test('native publisher keeps healthy Live Photos and publishes their marker without a duplicate still upload', async () => {
  const f=fixture('READY')
  assert.equal(await f.upload(f.input),'[[live-photo:live-id]]')
  const {rows,cancelled,staticFiles}=f.result()
  assert.ok(rows[0].live)
  assert.deepEqual(cancelled,[])
  assert.deepEqual(staticFiles,[])
})

test('native publisher refuses a late Live Photo result after an account switch without using the new session for cleanup or fallback', async () => {
  const f=fixture('SWITCH')
  await assert.rejects(f.upload(f.input), /Upload cancelled/)
  const { rows,cancelled,staticFiles,notices }=f.result()
  assert.equal(rows[0].remoteUrl,undefined)
  assert.deepEqual(cancelled,[])
  assert.deepEqual(staticFiles,[])
  assert.deepEqual(notices,[])
})
