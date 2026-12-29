import { createContext, forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { View, StyleSheet, type StyleProp, type ViewStyle, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { WebStageRenderer, type WebStageProps } from './WebStage'
import { moveRackWithScroll, rackPlacement, type RackGeometry as Geometry, type RackRect as Rect } from '@/src/lib/angel-stage-layout'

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
export const WebStageHost=forwardRef<WebStageHostHandle,{children:ReactNode;viewportRef:RefObject<View|null>;onRackDrag:(start:number,translation:number)=>void;style?:StyleProp<ViewStyle>}>(function WebStageHost({children,viewportRef,onRackDrag,style},ref){
 const root=useRef<View>(null)
 const current=useRef<Entry|null>(null),frame=useRef<number|null>(null),epoch=useRef(0),sequence=useRef(0),lastApplied=useRef(0)
 const [entry,setEntry]=useState<Entry|null>(null),[geometry,setGeometry]=useState<(Geometry&{frozen?:Rect})|null>(null)
 const [scrolling,setScrolling]=useState(false),[rackDragging,setRackDragging]=useState(false)
 const scrollOffset=useRef(0),scrollGeneration=useRef(0),scrollTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
 const refresh=useCallback(()=>{
  if(frame.current!==null)return
  frame.current=requestAnimationFrame(()=>{
   frame.current=null
   const selected=current.current,node=root.current,list=viewportRef.current,anchor=selected?.anchor.current
   if(!selected||!node||!list||!anchor)return
   const ticket=epoch.current,measurement=++sequence.current,scrollTicket=scrollGeneration.current
   node.measureInWindow((x,y,width,height)=>{
    const rootRect={x,y,width,height}
    if(!valid(rootRect)||epoch.current!==ticket||current.current?.id!==selected.id)return
    list.measureInWindow((lx,ly,lw,lh)=>{
     const listRect=relative({x:lx,y:ly,width:lw,height:lh},rootRect)
     anchor.measureInWindow((ax,ay,aw,ah)=>{
      if(epoch.current!==ticket||scrollTicket!==scrollGeneration.current||measurement<lastApplied.current||current.current?.id!==selected.id||!valid(listRect))return
      const rack=relative({x:ax,y:ay,width:aw,height:ah},rootRect)
      if(!valid(rack))return
      lastApplied.current=measurement
      const next={root:{x:0,y:0,width,height},list:listRect,rack}
      setGeometry(old=>{
       const props=current.current?.props, full=!!props&&(props.waiting||!!props.draws?.length)
       const frozen=full?old?.frozen??rackPlacement(next,true).fullRack:undefined
       return old&&old.frozen===frozen&&sameRect(old.root,next.root)&&sameRect(old.list,next.list)&&sameRect(old.rack,next.rack)?old:{...next,frozen}
      })
     })
    })
   })
  })
 },[viewportRef])
 const scroll=useCallback((offset:number)=>{
  if(!Number.isFinite(offset))return
  const delta=offset-scrollOffset.current
  if(!delta)return
  scrollOffset.current=offset
  scrollGeneration.current++
  setGeometry(old=>old?{...old,...moveRackWithScroll(old,delta)}:old)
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
    if(wasFull!==isFull)setGeometry(old=>old?{...old,frozen:isFull?rackPlacement(old,true).fullRack:undefined}:old)
   }
   current.current=next;setEntry(next);refresh()
  },
  clear(id){if(current.current?.id!==id)return;epoch.current++;current.current=null;setEntry(null);setGeometry(null)},
  refresh,
 }),[refresh])
 useEffect(()=>()=>{epoch.current++;if(frame.current!==null)cancelAnimationFrame(frame.current);if(scrollTimer.current!==null)clearTimeout(scrollTimer.current)},[])
 const full=!!entry&&(entry.props.waiting||!!entry.props.draws?.length)
 // Freeze the draw anchor instead of moving the user's list or following residual momentum.
 const placement=geometry?rackPlacement(geometry,full,geometry.frozen):null
 const {outer,inner,viewport,visible}=placement??{}
 // The overlay is a sibling of FlatList, so an Android WebView cannot bubble
 // vertical motion to it. Claim just vertical pans; horizontal browsing and
 // taps still belong to the WebView. No synthetic fling or draw-time scroll.
 const dragEnabled=!!visible&&!full&&!entry?.props.paused
 const dragStart=useRef<number|null>(null)
 const startRackPan=useCallback(()=>{dragStart.current=scrollOffset.current;setRackDragging(true)},[])
 const updateRackPan=useCallback((event:{translationY:number})=>{if(dragStart.current!==null)onRackDrag(dragStart.current,event.translationY)},[onRackDrag])
 const finishRackPan=useCallback(()=>{dragStart.current=null;setRackDragging(false)},[])
 const rackPan=useMemo(()=>Gesture.Pan().enabled(dragEnabled).maxPointers(1)
  .activeOffsetY([-10,10]).failOffsetX([-12,12]).runOnJS(true)
  // Gesture.Pan registers these JS callbacks; refs are accessed only after an input event.
  // eslint-disable-next-line react-hooks/refs -- Native gesture registration does not invoke callbacks during render.
  .onStart(startRackPan).onUpdate(updateRackPan).onFinalize(finishRackPan),[dragEnabled,startRackPan,updateRackPan,finishRackPan])
 return <View ref={root} collapsable={false} style={[{flex:1},style]} onLayout={refresh}>
  <SlotContext.Provider value={slot}>{children}</SlotContext.Provider>
  {entry&&outer&&inner&&viewport?<GestureDetector gesture={rackPan}><View collapsable={false} pointerEvents={full?'auto':'box-none'} style={[styles.layer,{left:outer.x,top:outer.y,width:outer.width,height:outer.height},!full&&!visible&&{opacity:0},!full&&{borderRadius:9}]}>
   <View pointerEvents={full||visible?'auto':'none'} collapsable={false} style={{position:'absolute',left:inner.x,top:inner.y,width:inner.width,height:inner.height,overflow:'hidden'}}>
    <WebStageRenderer key={entry.props.scopeKey} {...entry.props} viewport={viewport} full={full} rackVisible={!!visible||full} scrolling={(scrolling||rackDragging)&&!full}/>
   </View>
  </View></GestureDetector>:null}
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
const styles=StyleSheet.create({layer:{position:'absolute',overflow:'hidden',zIndex:20}})
