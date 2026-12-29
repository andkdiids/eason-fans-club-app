import { createContext, forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { View, StyleSheet, type StyleProp, type ViewStyle, useWindowDimensions } from 'react-native'
import Animated, { useAnimatedReaction, useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { WebStageRenderer, type WebStageProps } from './WebStage'
import { moveRackWithScroll, rackPlacement, rackUiTranslation, type RackGeometry as Geometry, type RackRect as Rect, type RackPanEvent } from '@/src/lib/angel-stage-layout'

type Entry = { id:symbol; props:WebStageProps; anchor:RefObject<View|null> }
type Slot = { register:(entry:Entry)=>void; clear:(id:symbol)=>void; refresh:()=>void }
const SlotContext=createContext<Slot|null>(null)
export type WebStageHostHandle={refresh:()=>void;scroll:(offset:number)=>void}
const sameRect=(a:Rect,b:Rect)=>Math.abs(a.x-b.x)<.5&&Math.abs(a.y-b.y)<.5&&Math.abs(a.width-b.width)<.5&&Math.abs(a.height-b.height)<.5
const relative=(r:Rect,root:Rect):Rect=>({x:r.x-root.x,y:r.y-root.y,width:r.width,height:r.height})
const valid=(r:Rect)=>[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>0&&r.height>0
const rackHeight=(width:number)=>Math.max(251,Math.min(278,width*.72))

/** One persistent native WebView, hosted above the list rather than inside its
 * clipped cells. Idle hit testing occupies only the rack rectangle; drawing
 * expands the same view to the root's viewport without changing the rack layout. */
export const WebStageHost=forwardRef<WebStageHostHandle,{children:ReactNode;viewportRef:RefObject<View|null>;nativeScroll:SharedValue<number>;onRackDrag:(start:number,translation:number)=>void;style?:StyleProp<ViewStyle>}>(function WebStageHost({children,viewportRef,nativeScroll,onRackDrag,style},ref){
 const root=useRef<View>(null)
 const current=useRef<Entry|null>(null),frame=useRef<number|null>(null),epoch=useRef(0),sequence=useRef(0),lastApplied=useRef(0)
 const [entry,setEntry]=useState<Entry|null>(null),[geometry,setGeometry]=useState<(Geometry&{frozen?:Rect;measuredOffset:number})|null>(null)
 const [scrolling,setScrolling]=useState(false),[rackDragging,setRackDragging]=useState(false)
 const scrollOffset=useRef(0),scrollGeneration=useRef(0),scrollTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
 const refresh=useCallback(()=>{
  if(frame.current!==null)return
  frame.current=requestAnimationFrame(()=>{
   frame.current=null
   const selected=current.current,node=root.current,list=viewportRef.current,anchor=selected?.anchor.current
   if(!selected||!node||!list||!anchor)return
   const ticket=epoch.current,measurement=++sequence.current,scrollTicket=scrollGeneration.current,measuredOffset=nativeScroll.value
   node.measureInWindow((x,y,width,height)=>{
    const rootRect={x,y,width,height}
    if(!valid(rootRect)||epoch.current!==ticket||current.current?.id!==selected.id)return
    list.measureInWindow((lx,ly,lw,lh)=>{
     const listRect=relative({x:lx,y:ly,width:lw,height:lh},rootRect)
     anchor.measureInWindow((ax,ay,aw,ah)=>{
      if(epoch.current!==ticket||scrollTicket!==scrollGeneration.current||Math.abs(nativeScroll.value-measuredOffset)>.5||measurement<lastApplied.current||current.current?.id!==selected.id||!valid(listRect))return
      const rack=relative({x:ax,y:ay,width:aw,height:ah},rootRect)
      if(!valid(rack))return
      lastApplied.current=measurement
      const next={root:{x:0,y:0,width,height},list:listRect,rack,measuredOffset}
      setGeometry(old=>{
       const props=current.current?.props, full=!!props&&(props.waiting||!!props.draws?.length)
       const frozen=full?old?.frozen??rackPlacement(next,true).fullRack:undefined
       return old&&old.frozen===frozen&&Math.abs(old.measuredOffset-measuredOffset)<.5&&sameRect(old.root,next.root)&&sameRect(old.list,next.list)&&sameRect(old.rack,next.rack)?old:{...next,frozen}
      })
     })
    })
   })
  })
 },[nativeScroll,viewportRef])
 const scroll=useCallback((offset:number)=>{
  if(!Number.isFinite(offset))return
  const delta=offset-scrollOffset.current
  if(!delta)return
  scrollOffset.current=offset
  scrollGeneration.current++
  // No React state/geometry updates on each list event; the UI-thread transform owns motion.
  setScrolling(true)
  if(scrollTimer.current!==null)clearTimeout(scrollTimer.current)
  scrollTimer.current=setTimeout(()=>{scrollTimer.current=null;setScrolling(false);refresh()},160)
 },[refresh])
 useImperativeHandle(ref,()=>({refresh,scroll}),[refresh,scroll])
 const slot=useMemo<Slot>(()=>({
  register(next){
   const previous=current.current
   if(previous?.id!==next.id){epoch.current++;setGeometry(null)}
   else {
    const wasFull=previous.props.waiting||!!previous.props.draws?.length
    const isFull=next.props.waiting||!!next.props.draws?.length
    if(wasFull!==isFull)setGeometry(old=>old?{...old,frozen:isFull?rackPlacement(moveRackWithScroll(old,nativeScroll.value-old.measuredOffset),true).fullRack:undefined}:old)
   }
   current.current=next;setEntry(next);refresh()
  },
  clear(id){if(current.current?.id!==id)return;epoch.current++;current.current=null;setEntry(null);setGeometry(null)},
  refresh,
 }),[nativeScroll,refresh])
 useEffect(()=>()=>{epoch.current++;if(frame.current!==null)cancelAnimationFrame(frame.current);if(scrollTimer.current!==null)clearTimeout(scrollTimer.current)},[])
 const full=!!entry&&(entry.props.waiting||!!entry.props.draws?.length)
 // Freeze the draw anchor instead of moving the user's list or following residual momentum.
 const placement=geometry?rackPlacement(geometry,full,geometry.frozen):null
 const viewport=placement?.viewport
 const [visible,setVisible]=useState(false)
 // The list is a fixed native clip. The rack moves inside it on the UI runtime.
 // Layout, bridge payload and WebView dimensions are unchanged by scrolling.
 const clip=geometry?(full?geometry.root:geometry.list):null
 const rack=geometry?(full?geometry.root:geometry.rack):null
 const rackTransform=useAnimatedStyle(()=>({
  transform:[{translateY:geometry?rackUiTranslation(geometry.measuredOffset,nativeScroll.value,full):0}],
 }),[full,geometry])
 useAnimatedReaction(()=>{
  if(!geometry)return false
  if(full)return true
  const y=geometry.rack.y+rackUiTranslation(geometry.measuredOffset,nativeScroll.value,false)
  return y<geometry.list.y+geometry.list.height&&y+geometry.rack.height>geometry.list.y
 },(next,previous)=>{if(next!==previous)scheduleOnRN(setVisible,next)},[full,geometry])
 // The bundled document owns touch routing. Its trusted, bounded vertical
 // translation uses screen coordinates; native recognizers can be cancelled
 // by a WebView child on some viewport sizes. Only the list is repositioned.
 const activeRackPan=useRef<{id:number;start:number}|null>(null)
 const pendingRackPan=useRef<{start:number;translation:number}|null>(null)
 const rackPanFrame=useRef<number|null>(null)
 const cancelRackPanFrame=useCallback(()=>{
  if(rackPanFrame.current!==null)cancelAnimationFrame(rackPanFrame.current)
  rackPanFrame.current=null;pendingRackPan.current=null
 },[])
 const rackPan=useCallback((event:RackPanEvent)=>{
  if(event.phase==='begin'){
   cancelRackPanFrame()
   activeRackPan.current={id:event.id,start:nativeScroll.value};setRackDragging(true);return
  }
  const pan=activeRackPan.current
  if(!pan||pan.id!==event.id)return
  if(event.phase==='end'){activeRackPan.current=null;setRackDragging(false);return}
  // The renderer may deliver begin/move/end in a single native event batch.
  // Keep the newest real finger offset and submit it on the next frame, even
  // when release was delivered in that same batch. Never scroll after a draw.
  pendingRackPan.current={start:pan.start,translation:event.translation}
  if(rackPanFrame.current===null)rackPanFrame.current=requestAnimationFrame(()=>{
   rackPanFrame.current=null
   const pending=pendingRackPan.current;pendingRackPan.current=null
   const props=current.current?.props
   if(pending&&props&&!props.waiting&&!props.draws?.length&&!props.paused)onRackDrag(pending.start,pending.translation)
  })
 },[cancelRackPanFrame,nativeScroll,onRackDrag])
 useEffect(()=>{if(full||!visible||entry?.props.paused){activeRackPan.current=null;cancelRackPanFrame();setRackDragging(false)}},[full,visible,entry?.props.paused,cancelRackPanFrame])
 useEffect(()=>()=>cancelRackPanFrame(),[cancelRackPanFrame])
 return <View ref={root} collapsable={false} style={[{flex:1},style]} onLayout={refresh}>
  <SlotContext.Provider value={slot}>{children}</SlotContext.Provider>
  {entry&&geometry&&clip&&rack&&viewport?<View collapsable={false} pointerEvents={full?'auto':'box-none'} style={[styles.layer,{left:clip.x,top:clip.y,width:clip.width,height:clip.height}]}>
   <Animated.View collapsable={false} pointerEvents={full||visible?'auto':'none'} style={[styles.rackClip,{left:rack.x-clip.x,top:rack.y-clip.y,width:rack.width,height:rack.height},!full&&{borderRadius:9},rackTransform]}>
    <View collapsable={false} style={{position:'absolute',left:0,top:0,width:geometry.root.width,height:geometry.root.height}}>
     <WebStageRenderer key={entry.props.scopeKey} {...entry.props} viewport={viewport} full={full} rackVisible={visible||full} scrolling={(scrolling||rackDragging)&&!full} onRackPan={rackPan}/>
    </View>
   </Animated.View>
  </View>:null}
 </View>
})

/** The list always keeps the original fixed-height rack placeholder. */
export function WebStageAnchor(props:WebStageProps){
 const slot=useContext(SlotContext),anchor=useRef<View>(null),id=useRef(Symbol('angel-rack'))
 const {width}=useWindowDimensions()
 useLayoutEffect(()=>{slot?.register({id:id.current,props,anchor})})
 useLayoutEffect(()=>()=>slot?.clear(id.current),[slot])
 return <View ref={anchor} collapsable={false} testID="angel-gift-rack-anchor" onLayout={slot?.refresh} style={{height:rackHeight(width),width:'100%'}} />
}
const styles=StyleSheet.create({layer:{position:'absolute',overflow:'hidden',zIndex:20},rackClip:{position:'absolute',overflow:'hidden'}})
