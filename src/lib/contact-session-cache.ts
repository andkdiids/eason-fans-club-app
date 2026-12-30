/** Last authorized directory snapshots for a single session only, never persisted. */
export class ContactSessionCache<T>{
 private generation:string|number|null=null
 private entries=new Map<string,T>()
 private scope(generation:string|number){if(this.generation!==generation){this.entries.clear();this.generation=generation}}
 get(generation:string|number,key:string|null):T|undefined{this.scope(generation);return this.entries.get(key??'')}
 set(generation:string|number,key:string|null,value:T){this.scope(generation);const k=key??'';this.entries.delete(k);this.entries.set(k,value);while(this.entries.size>5){const first=this.entries.keys().next().value;if(first!==undefined)this.entries.delete(first)}}
 clear(generation:string|number){this.scope(generation);this.entries.clear()}
}
