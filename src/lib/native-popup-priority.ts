import {useLayoutEffect,useSyncExternalStore} from 'react'
const blockers=new Set<symbol>()
const listeners=new Set<()=>void>()
const notify=()=>{for(const listener of listeners)listener()}
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener)}}
export const nativePopupBlocked=()=>blockers.size>0
export function acquireNativePopupBlocker(){const token=Symbol();blockers.add(token);notify();return()=>{if(blockers.delete(token))notify()}}
export function useNativePopupBlocked(){return useSyncExternalStore(subscribe,nativePopupBlocked,()=>true)}
export function useNativePopupBlocker(blocked:boolean){useLayoutEffect(()=>blocked?acquireNativePopupBlocker():undefined,[blocked])}
const safeTabs=new Set(['index','home','center','profile','easmusic'])
const browsingRoutes=new Set(['post','user','search','badges','badge-series','easmusic','points-history','checkin-history','prescription-history','prescription-detail'])
// Only screens without interactive composers, draws, redemption, payment or
// permission dialogs receive automatic reminders. The pending claim is retained
// until the user's next ordinary browsing surface.
export function isNativeReminderSafeRoute(segments:readonly string[]){const root=segments[0];if(root==='(tabs)')return segments.length===1||segments.length===2&&safeTabs.has(segments[1]);if(browsingRoutes.has(root))return true;return (root==='event-center'||root==='material-redemptions')&&(segments.length===1||segments[1]==='index')}
