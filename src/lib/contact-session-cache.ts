/** Recent authorized directory snapshots: bounded, never persisted or shared across sessions. */
export const CONTACT_STALE_MS=60*60_000
export const CONTACT_FRESH_MS=30_000
export class ContactSessionCache<T>{
 private generation:string|number|null=null
 private entries=new Map<string,{value:T,at:number}>()
 private pending=new Map<string,Promise<T>>()
 constructor(private clock:()=>number=Date.now){}
 private scope(generation:string|number){if(this.generation!==generation){this.entries.clear();this.pending.clear();this.generation=generation}}
 get(generation:string|number,key:string|null,maxAge=CONTACT_STALE_MS):T|undefined{this.scope(generation);const k=key??'';const entry=this.entries.get(k);if(!entry||this.clock()-entry.at>maxAge)return undefined;this.entries.delete(k);this.entries.set(k,entry);return entry.value}
 set(generation:string|number,key:string|null,value:T){this.scope(generation);const k=key??'';this.entries.delete(k);this.entries.set(k,{value,at:this.clock()});while(this.entries.size>5){const first=this.entries.keys().next().value;if(first!==undefined)this.entries.delete(first)}}
 clear(generation:string|number){this.scope(generation);this.entries.clear();this.pending.clear()}
 read(generation:string|number,key:string|null,loader:()=>Promise<T>,force=false):Promise<T>{
  this.scope(generation);const k=key??''
  if(!force){const fresh=this.get(generation,key,CONTACT_FRESH_MS);if(fresh!==undefined)return Promise.resolve(fresh)}
  const existing=this.pending.get(k);if(existing)return existing
  const promise=Promise.resolve().then(loader).then(value=>{if(this.generation===generation&&this.pending.get(k)===promise)this.set(generation,key,value);return value}).catch((error:unknown)=>{if(this.generation===generation&&this.pending.get(k)===promise&&typeof error==='object'&&error!==null&&'status' in error&&[401,403,404,410].includes(Number(error.status)))this.entries.delete(k);throw error}).finally(()=>{if(this.generation===generation&&this.pending.get(k)===promise)this.pending.delete(k)})
  this.pending.set(k,promise);return promise
 }
}