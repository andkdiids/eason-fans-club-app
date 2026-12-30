// No nickname or private remark ever leaves the already-authenticated HTTP response.
// In-memory invalidation, scoped to the active API session generation only.
const listeners=new Set<(generation:number)=>void>()
export function subscribeFriendRemarkChange(listener:(generation:number)=>void){listeners.add(listener);return()=>{listeners.delete(listener)}}
export function publishFriendRemarkChange(generation:number){for(const listener of [...listeners])listener(generation)}
