type Stop=()=>void|Promise<void>
type Resume=()=>void|Promise<void>
type MusicKind='easmusic'|'deck'
type MusicController={suspend:(reason?:'voice'|'other-music')=>Promise<Resume|null>}
type MusicEntry={controller:MusicController;version:number}
export function createVoiceAudioCoordinator(){
 const music=new Map<MusicKind,MusicEntry>()
 let preferred:MusicKind='easmusic'
 let active:{token:number;stop:Stop;resume:Resume|null}|null=null
 let next=0,pending=0,serial=Promise.resolve<unknown>(undefined)
 const enqueue=<T>(fn:()=>Promise<T>):Promise<T>=>{const result=serial.then(fn,fn);serial=result.catch(()=>undefined);return result}
 const invalidate=(kind:MusicKind)=>{const entry=music.get(kind);if(entry)entry.version++}
 return {
  registerMusic(controller:MusicController,kind:MusicKind='easmusic'){
   const entry={controller,version:0};music.set(kind,entry)
   if(active||pending)void enqueue(async()=>{
    const session=active;if(!session||music.get(kind)!==entry)return
    const version=entry.version,fn=await controller.suspend('voice')
    if(fn&&active===session&&!session.resume)session.resume=()=>{if(music.get(kind)===entry&&entry.version===version)return fn()}
   }).catch(()=>undefined)
   return ()=>{if(music.get(kind)===entry){entry.version++;music.delete(kind)}}
  },
  claim(stop:Stop){pending++;return enqueue(async()=>{
   const old=active;active=null;let resume=old?.resume??null
   if(old)await old.stop()
   else {
    const available:{kind:MusicKind;resume:Resume}[]=[]
    // Both providers are checked, but a voice lease never resumes two
    // concurrent music sources. The last explicit music intent wins.
    for(const [kind,entry] of music){
     const version=entry.version,fn=await entry.controller.suspend('voice')
     if(fn)available.push({kind,resume:()=>{if(music.get(kind)===entry&&entry.version===version)return fn()}})
    }
    resume=available.find(item=>item.kind===preferred)?.resume??available[0]?.resume??null
   }
   const token=++next;active={token,stop,resume};return token
  }).finally(()=>{pending--})},
  isVoiceActive(){return Boolean(active)||pending>0},
  release(token:number){return enqueue(async()=>{if(active?.token!==token)return;const old=active;active=null;if(old.resume)await old.resume()})},
  userMusicAction(){return enqueue(async()=>{const old=active;active=null;if(old)await old.stop()})},
  startMusic(kind:MusicKind){return enqueue(async()=>{
   const old=active;active=null;if(old)await old.stop()
   preferred=kind
   for(const [other,entry] of music)if(other!==kind){entry.version++;await entry.controller.suspend('other-music')}
  })},
  cancelMusicResume(kind:MusicKind){invalidate(kind)},
  cancelAll(){return enqueue(async()=>{const old=active;active=null;if(old)await old.stop()})}
 }
}
export const voiceAudioCoordinator=createVoiceAudioCoordinator()
