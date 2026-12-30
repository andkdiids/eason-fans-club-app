import { useEffect,useMemo,useState } from 'react'
import { AppState } from 'react-native'
import {allocateFrameEffectModes,type FrameEffectMode} from './avatar-frame-built-in-effects'

type Slot={priority:number;update:(mode:FrameEffectMode)=>void;mode:FrameEffectMode}
const slots=new Map<symbol,Slot>()
let unsubscribe:(()=>void)|null=null,scheduled=false,foreground=AppState.currentState==='active'
// Native budget intentionally bounded: one priority full compositor (detail preview)
// and at most two reduced compositors. Small/dense avatars remain static.
function allocate(){scheduled=false
 const ordered=[...slots.values()],modes=allocateFrameEffectModes(ordered.map(slot=>slot.priority),foreground)
 ordered.forEach((slot,i)=>{const next=modes[i];if(next!==slot.mode){slot.mode=next;slot.update(next)}})
}
function schedule(){if(!scheduled){scheduled=true;queueMicrotask(allocate)}}
export function useFrameEffectSlot(enabled:boolean,priority:number):FrameEffectMode{
 const ticket=useMemo(()=>Symbol(String(enabled)+':'+priority),[enabled,priority])
 const [entry,setEntry]=useState<{ticket:symbol;mode:FrameEffectMode}|null>(null)
 useEffect(()=>{if(!enabled)return;const key=ticket;if(slots.size===0){foreground=AppState.currentState==='active';const sub=AppState.addEventListener('change',state=>{foreground=state==='active';schedule()});unsubscribe=()=>sub.remove()}
 slots.set(key,{priority,update:mode=>setEntry({ticket:key,mode}),mode:'off'});schedule()
 return ()=>{slots.delete(key);if(slots.size===0){unsubscribe?.();unsubscribe=null}else schedule()}
 },[enabled,priority,ticket])
 return enabled&&entry?.ticket===ticket?entry.mode:'off'
}
