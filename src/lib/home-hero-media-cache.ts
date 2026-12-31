import { Directory, File, Paths } from 'expo-file-system'
import { fetch } from 'expo/fetch'
import { HERO_CACHE_AGE_MS, HERO_MAX_CACHE_BYTES, HERO_MAX_CACHE_FILES, HERO_MAX_FILE_BYTES, publicHeroCacheName, validHeroImageHeader } from './home-hero-cache-policy'

const folder = new Directory(Paths.cache, 'ecfc-hero-public-v1')
const pending = new Map<string, Promise<string|null>>()
const inUse = new Map<string, number>()
let serial: Promise<unknown> = Promise.resolve()

function cacheFile(source:string) {
  const name=publicHeroCacheName(source)
  return name?new File(folder,name):null
}
export function getCachedHeroMedia(source:string) {
  try {
    const f=cacheFile(source)
    if (!f?.exists) return null
    const info=f.info()
    if(!info.size || info.size>HERO_MAX_FILE_BYTES || Date.now()-(info.modificationTime||0)>HERO_CACHE_AGE_MS) return null
    return f.uri
  }catch{return null}
}
export function retainHeroMedia(source:string) {
  const name=publicHeroCacheName(source)
  if(!name)return ()=>{}
  inUse.set(name,(inUse.get(name)||0)+1)
  return ()=>{
    const count=(inUse.get(name)||1)-1
    if(count>0)inUse.set(name,count)
    else inUse.delete(name)
  }
}
export function discardHeroMedia(source:string) {
  try { const f=cacheFile(source);if(f?.exists)f.delete() }catch{/* cache only */}
}
function prune(keep:string,reservedBytes:number){
  // Limit to files made by this cache, preserve every mounted image, and never
  // remove originals, media downloads, drafts or other app storage.
  const names=/^home-[0-9]{1,3}-(mobile|desktop)_[a-f0-9-]{36}_(?:hero\.webp|asset\.(?:gif|apng|webp|png|jpg|jpeg))$/
  const entriesOnDisk=folder.list().filter((x):x is File=>x instanceof File)
  for(const file of entriesOnDisk)if(file.name.endsWith('.partial')&&names.test(file.name.slice(0,-8)))file.delete()
  const files=entriesOnDisk.filter(file=>names.test(file.name))
  const entries=files.map(f=>({f,info:f.info()})).sort((a,b)=>(a.info.modificationTime||0)-(b.info.modificationTime||0))
  let bytes=entries.reduce((n,e)=>n+(e.info.size||0),0),count=entries.length
  for(const e of entries){
    if(e.f.name===keep||inUse.has(e.f.name))continue
    const expired=Date.now()-(e.info.modificationTime||0)>HERO_CACHE_AGE_MS
    if(!expired && bytes+reservedBytes<=HERO_MAX_CACHE_BYTES && count+1<=HERO_MAX_CACHE_FILES)continue
    e.f.delete();bytes-=e.info.size||0;count--
  }
  return bytes+reservedBytes<=HERO_MAX_CACHE_BYTES&&count+1<=HERO_MAX_CACHE_FILES
}
async function download(source:string):Promise<string|null>{
  const file=cacheFile(source)
  if(!file)return null
  const cached=getCachedHeroMedia(source)
  if(cached)return cached
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),12_000)
  const temp=new File(folder,file.name+'.partial')
  try{
    if(!folder.exists)folder.create({intermediates:true,idempotent:true})
    if(file.exists)file.delete()
    if(temp.exists)temp.delete()
    // Reserve maximum in advance: oversized or slow source never exceeds total cap.
    if(!prune(file.name,HERO_MAX_FILE_BYTES))return null
    const response=await fetch(source,{credentials:'omit',redirect:'error',signal:controller.signal})
    const declared=Number(response.headers.get('content-length')||0)
    if(!response.ok||response.url!==source||!response.body||!/^image\/(?:gif|png|apng|webp|jpeg)(?:;|$)/i.test(response.headers.get('content-type')||'')||declared>HERO_MAX_FILE_BYTES){
      await response.body?.cancel().catch(()=>undefined);return null
    }
    const reader=response.body.getReader()
    temp.create()
    const handle=temp.open()
    let bytes=0,header=new Uint8Array(12),headerLength=0
    try{
      for(;;){
        const part=await reader.read()
        if(part.done)break
        bytes+=part.value.byteLength
        if(bytes>HERO_MAX_FILE_BYTES)throw new Error('HERO_CACHE_LIMIT')
        if(headerLength<12){const count=Math.min(12-headerLength,part.value.byteLength);header.set(part.value.subarray(0,count),headerLength);headerLength+=count}
        handle.writeBytes(part.value)
      }
    }finally{handle.close();await reader.cancel().catch(()=>undefined)}
    if(headerLength<12||!validHeroImageHeader(header)||!bytes||(declared>0&&declared!==bytes))return null
    temp.move(file)
    return file.uri
  }catch{return null}
  finally{clearTimeout(timer);try{if(temp.exists&&temp.uri!==file.uri)temp.delete()}catch{/* cache only */}}
}
export function cacheHeroMedia(source:string):Promise<string|null>{
  if(!publicHeroCacheName(source))return Promise.resolve(null)
  const hit=getCachedHeroMedia(source)
  if(hit)return Promise.resolve(hit)
  const existing=pending.get(source)
  if(existing)return existing
  if(pending.size>=8)return Promise.resolve(null)
  const work=serial.then(()=>download(source),()=>download(source)).finally(()=>pending.delete(source))
  serial=work
  pending.set(source,work)
  return work
}
