type Stop=()=>void|Promise<void>
type Resume=()=>void|Promise<void>
type MusicController={suspend:()=>Promise<Resume|null>}
export function createVoiceAudioCoordinator(){
 let music:MusicController|null=null
 let active:{token:number;stop:Stop;resume:Resume|null}|null=null
 let next=0,serial=Promise.resolve<unknown>(undefined)
 const enqueue=<T>(fn:()=>Promise<T>):Promise<T>=>{const result=serial.then(fn,fn);serial=result.catch(()=>undefined);return result}
 return {
  registerMusic(controller:MusicController){music=controller;return ()=>{if(music===controller){music=null;const old=active;active=null;if(old)void enqueue(async()=>{await old.stop()})}}},
  claim(stop:Stop){return enqueue(async()=>{const old=active;active=null;let resume=old?.resume??null;if(old)await old.stop();else if(music)resume=await music.suspend();const token=++next;active={token,stop,resume};return token})},
  release(token:number){return enqueue(async()=>{if(active?.token!==token)return;const old=active;active=null;if(old.resume)await old.resume()})},
  userMusicAction(){return enqueue(async()=>{const old=active;active=null;if(old)await old.stop()})},
  cancelAll(){return enqueue(async()=>{const old=active;active=null;if(old)await old.stop()})}
 }
}
export const voiceAudioCoordinator=createVoiceAudioCoordinator()
