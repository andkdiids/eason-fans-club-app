import { createContext, forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { View, StyleSheet, type StyleProp, type ViewStyle, useWindowDimensions } from 'react-native'
import { WebStageRenderer, type WebStageProps } from './WebStage'

type Rect = { x:number; y:number; width:number; height:number }
type Geometry = { root:Rect; list:Rect; rack:Rect }
type Entry = { id:symbol; props:WebStageProps; anchor:RefObject<View|null> }
type Slot = { register:(entry:Entry)=>void; clear:(id:symbol)=>void; refresh:()=>void }
const SlotContext=createContext<Slot|null>(null)
export type WebStageHostHandle={refresh:()=>void}
const sameRect=(a:Rect,b:Rect)=>Math.abs(a.x-b.x)<.5&&Math.abs(a.y-b.y)<.5&&Math.abs(a.width-b.width)<.5&&Math.abs(a.height-b.height)<.5
const relative=(r:Rect,root:Rect):Rect=>({x:r.x-root.x,y:r.y-root.y,width:r.width,height:r.height})
const intersection=(a:Rect,b:Rect):Rect=>{
 const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y)
 return {x,y,width:Math.max(0,Math.min(a.x+a.width,b.x+b.width)-x),height:Math.max(0,Math.min(a.y+a.height,b.y+b.height)-y)}
}
const valid=(r:Rect)=>[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>0&&r.height>0
const rackHeight=(width:number)=>Math.max(251,Math.min(278,width*.72))

/** One persistent native WebView, hosted above the list rather than inside its
 * clipped cells. Idle hit testing occupies only the rack rectangle; drawing
 * expands the same view to the root's viewport without changing the rack layout. */
export const WebStageHost=forwardRef<WebStageHostHandle,{children:ReactNode;viewportRef:RefObject<View|null>;style?:StyleProp<ViewStyle>}>(function WebStageHost({children,viewportRef,style},ref){
 const root=useRef<View>(null)
 const current=useRef<Entry|null>(null),frame=useRef<number|null>(null),epoch=useRef(0),sequence=useRef(0),lastApplied=useRef(0)
 const [entry,setEntry]=useState<Entry|null>(null),[geometry,setGeometry]=useState<Geometry|null>(null)
 const refresh=useCallback(()=>{
  if(frame.current!==null)return
  frame.current=requestAnimationFrame(()=>{
   frame.current=null
   const selected=current.current,node=root.current,list=viewportRef.current,anchor=selected?.anchor.current
   if(!selected||!node||!list||!anchor)return
   const ticket=epoch.current,measurement=++sequence.current
   node.measureInWindow((x,y,width,height)=>{
    const rootRect={x,y,width,height}
    if(!valid(rootRect)||epoch.current!==ticket||current.current?.id!==selected.id)return
    list.measureInWindow((lx,ly,lw,lh)=>{
     const listRect=relative({x:lx,y:ly,width:lw,height:lh},rootRect)
     anchor.measureInWindow((ax,ay,aw,ah)=>{
      if(epoch.current!==ticket||measurement<lastApplied.current||current.current?.id!==selected.id||!valid(listRect))return
      const rack=relative({x:ax,y:ay,width:aw,height:ah},rootRect)
      if(!valid(rack))return
      lastApplied.current=measurement
      const next={root:{x:0,y:0,width,height},list:listRect,rack}
      setGeometry(old=>old&&sameRect(old.root,next.root)&&sameRect(old.list,next.list)&&sameRect(old.rack,next.rack)?old:next)
     })
    })
   })
  })
 },[viewportRef])
 useImperativeHandle(ref,()=>({refresh}),[refresh])
 const slot=useMemo<Slot>(()=>({
  register(next){if(current.current?.id!==next.id){epoch.current++;setGeometry(null)}current.current=next;setEntry(next);refresh()},
  clear(id){if(current.current?.id!==id)return;epoch.current++;current.current=null;setEntry(null);setGeometry(null)},
  refresh,
 }),[refresh])
 useEffect(()=>()=>{epoch.current++;if(frame.current!==null)cancelAnimationFrame(frame.current)},[])
 const full=!!entry&&(entry.props.waiting||!!entry.props.draws?.length)
 // Keep the rack centered at its measured location. While a draw scrolls the
 // list into position, clamp only an offscreen anchor, not the rack dimensions.
 const rack=geometry?.rack
 const clip=geometry&&rack?intersection(intersection(rack,geometry.list),geometry.root):null
 const visible=!!clip&&valid(clip)
 const fullRack=geometry&&rack?{...rack,x:Math.max(0,Math.min(geometry.root.width-rack.width,rack.x)),y:Math.max(geometry.list.y,Math.min(geometry.root.height-rack.height,rack.y))}:null
 // The native WebView ALWAYS has root dimensions and root coordinates. Only
 // the outer hit/paint aperture changes size. Expanding the aperture can no
 // longer paint the previous rack-local HTML at the root's upper left while
 // waiting for the asynchronous WebView message to update its viewport.
 const outer=geometry?(full?geometry.root:visible?clip:{x:0,y:0,width:1,height:1}):null
 const inner=geometry&&outer?{x:-outer.x,y:-outer.y,width:geometry.root.width,height:geometry.root.height}:null
 const displayRack=full?fullRack:rack
 const viewport=geometry&&displayRack?{left:displayRack.x,top:displayRack.y,width:displayRack.width,height:displayRack.height,viewWidth:geometry.root.width,viewHeight:geometry.root.height,phoneWidth:geometry.root.width}:null
 return <View ref={root} collapsable={false} style={[{flex:1},style]} onLayout={refresh}>
  <SlotContext.Provider value={slot}>{children}</SlotContext.Provider>
  {entry&&outer&&inner&&viewport?<View pointerEvents={full?'auto':'box-none'} style={[styles.layer,{left:outer.x,top:outer.y,width:outer.width,height:outer.height},!full&&!visible&&{opacity:0},!full&&{borderRadius:9}]}>
   <View pointerEvents={full||visible?'auto':'none'} collapsable={false} style={{position:'absolute',left:inner.x,top:inner.y,width:inner.width,height:inner.height,overflow:'hidden'}}>
    <WebStageRenderer key={entry.props.scopeKey} {...entry.props} viewport={viewport} full={full} rackVisible={visible||full}/>
   </View>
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
const styles=StyleSheet.create({layer:{position:'absolute',overflow:'hidden',zIndex:20}})
