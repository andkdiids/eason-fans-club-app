import type { FrameArt } from '@/src/api/avatar-frames'

type Listener=(frame:FrameArt|null)=>void
/** A single bounded batch queue for visible identities; late results never overwrite a newer equipment mutation. */
export class AvatarFrameStore {
  private generation:number
  private cache=new Map<number,{frame:FrameArt|null;expires:number;revision:number}>()
  private listeners=new Map<number,Set<Listener>>()
  private queued=new Set<number>()
  private timer:ReturnType<typeof setTimeout>|null=null
  private heartbeat:ReturnType<typeof setInterval>|null=null
  private active=false
  constructor(private readonly readGeneration:()=>number,private readonly fetchFrames:(uids:number[])=>Promise<Record<number,FrameArt|null>>,private readonly now=Date.now){this.generation=readGeneration()}
  private resetIfChanged(){const next=this.readGeneration();if(next===this.generation)return;this.generation=next;this.cache.clear();this.queued.clear();for(const listeners of this.listeners.values())for(const notify of listeners)notify(null);this.listeners.clear();if(this.timer)clearTimeout(this.timer);if(this.heartbeat)clearInterval(this.heartbeat);this.timer=null;this.heartbeat=null;this.active=false}
  subscribe(uid:number,notify:Listener){this.resetIfChanged();if(!Number.isSafeInteger(uid)||uid<1){notify(null);return()=>{}};const listeners=this.listeners.get(uid)??new Set<Listener>();listeners.add(notify);this.listeners.set(uid,listeners);const item=this.cache.get(uid);notify(item&&item.expires>this.now()?item.frame:null);if(!item||item.expires<=this.now()){this.queued.add(uid);this.schedule()};if(!this.heartbeat)this.heartbeat=setInterval(()=>{this.resetIfChanged();for(const id of this.listeners.keys())if((this.cache.get(id)?.expires??0)<=this.now())this.queued.add(id);this.schedule()},30_000);return()=>{listeners.delete(notify);if(!listeners.size&&this.listeners.get(uid)===listeners)this.listeners.delete(uid);if(!this.listeners.size&&this.heartbeat){clearInterval(this.heartbeat);this.heartbeat=null}}}
  publish(uid:number,frame:FrameArt|null){this.resetIfChanged();const revision=(this.cache.get(uid)?.revision??0)+1;this.save(uid,frame,revision);this.queued.delete(uid)}
  private save(uid:number,frame:FrameArt|null,revision:number){this.cache.delete(uid);this.cache.set(uid,{frame,expires:this.now()+30_000,revision});for(const listener of this.listeners.get(uid)??[])listener(frame);if(this.cache.size>1000)for(const id of this.cache.keys()){if(!this.listeners.has(id)){this.cache.delete(id);if(this.cache.size<=1000)break}}}
  private schedule(){if(this.timer||this.active||!this.queued.size)return;this.timer=setTimeout(()=>{this.timer=null;void this.flush()},30)}
  private async flush(){this.resetIfChanged();if(this.active||!this.queued.size)return;this.active=true;const generation=this.generation;const ids=[...this.queued].slice(0,100);const versions=ids.map(id=>this.cache.get(id)?.revision??0);ids.forEach(id=>this.queued.delete(id));try{const frames=await this.fetchFrames(ids);if(generation!==this.readGeneration()||generation!==this.generation)return;ids.forEach((id,index)=>{if((this.cache.get(id)?.revision??0)===versions[index]&&Object.hasOwn(frames,id))this.save(id,frames[id],versions[index])})}catch{/* no failed response is cached as authoritative */}finally{if(generation===this.generation){this.active=false;this.schedule()}}}
}
