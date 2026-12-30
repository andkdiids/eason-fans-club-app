import { useEffect, useMemo } from 'react'
import { Image, View } from 'react-native'
import {useImage} from '@shopify/react-native-skia'
import {useIsFocused} from 'expo-router'
import {AvatarFrameBuiltInEffects} from '@/src/components/AvatarFrameBuiltInEffects'
import {normalizeFrameBuiltInEffects,planFrameBuiltInEffects} from '@/src/lib/avatar-frame-built-in-effects'
import {useFrameEffectSlot} from '@/src/lib/avatar-frame-effect-budget'
import Animated,{cancelAnimation,Easing,interpolate,useAnimatedStyle,useReducedMotion,useSharedValue,withRepeat,withTiming} from 'react-native-reanimated'
import type { FrameArt } from '@/src/api/avatar-frames'
import { framePngBox, framePngOverlays, type FramePng } from '@/src/lib/avatar-frame-png'
import { resolveMediaUrl } from '@/src/lib/media-url'

function PngOverlay({item,size,animate}:{item:FramePng;size:number;animate:boolean}){
 const motion=item.motion,progress=useSharedValue(0),box=framePngBox(size,item),active=Boolean(animate&&motion)
 const duration=motion?Math.max(.4,motion.duration/motion.speed):0
 useEffect(()=>{cancelAnimation(progress);progress.value=0;if(active)progress.value=withRepeat(withTiming(1,{duration:duration*1000,easing:Easing.linear}),-1,false);return()=>cancelAnimation(progress)},[active,duration,progress])
 const animated=useAnimatedStyle(()=>{
   if(!motion||!active)return {opacity:1,transform:[{translateX:0},{translateY:0},{scale:1},{rotate:'0deg'}]}
   const t=progress.value,travel=size*.5*motion.distance,drift=size*.05,spin=motion.rotation*duration,turn=360*motion.direction
   let opacity=1,x=0,y=0,scale=1,rotation=0
   switch(motion.type){
    case 'COIN_RISE':opacity=interpolate(t,[0,.13,.43,.9,1],[0,1,1,0,0]);x=interpolate(t,[0,.43,1],[0,drift,-.45*drift]);y=-travel*t;scale=interpolate(t,[0,.43,1],[.5,1,.28]);rotation=spin*t;break
    case 'STAR_TWINKLE':opacity=interpolate(t,[0,.32,.6,.72,1],[.05,1,.25,.85,.05]);scale=interpolate(t,[0,.32,.6,1],[.35,1.35,.6,.35]);rotation=interpolate(t,[0,.32,1],[0,25+spin,0]);y=-.035*travel*Math.sin(Math.PI*t);break
    case 'DIAMOND_SHINE':opacity=interpolate(t,[0,.52,.74,1],[.2,.2,1,.2]);scale=interpolate(t,[0,.52,.74,1],[.65,.65,1.28,.65]);rotation=spin*Math.sin(Math.PI*t);break
    case 'LIGHT_ORBIT':case 'AURORA_FLOW':rotation=turn*t;break
    case 'METAL_SWEEP':x=interpolate(t,[0,.15,.78,1],[-.95*box.width,-.95*box.width,.95*box.width,.95*box.width]);break
    case 'BREATHING_GLOW':opacity=interpolate(t,[0,.5,1],[.12,1,.12]);scale=interpolate(t,[0,.5,1],[.91,1.02,.91]);break
    case 'ENERGY_PULSE':opacity=interpolate(t,[0,.7,.78,.99,1],[0,0,1,0,0]);scale=interpolate(t,[0,.7,.99,1],[.87,.87,1.12,1.12]);break
    case 'WATER_RIPPLE':opacity=interpolate(t,[0,.25,1],[0,.88,0]);scale=interpolate(t,[0,1],[.78,1.16]);break
    case 'SNOWFALL':case 'PETAL_FALL':case 'RIBBON_FALL':opacity=interpolate(t,[0,.2,.72,1],[0,1,1,0]);x=drift*Math.sin(t*Math.PI);y=travel*t;rotation=(motion.type==='PETAL_FALL'?290:180)*t+spin*t;break
    case 'FLOATING_NOTES':opacity=interpolate(t,[0,.25,.68,1],[0,1,1,0]);x=drift*Math.sin(Math.PI*t);y=-travel*t;rotation=interpolate(t,[0,.4,1],[0,24,-26+spin]);break
    case 'RISING_HEARTS':opacity=interpolate(t,[0,.2,.6,1],[0,1,1,0]);x=drift*t;y=-travel*t;scale=interpolate(t,[0,1],[.4,1.35]);rotation=spin*t;break
    case 'FIREFLY_GLOW':opacity=interpolate(t,[0,.45,.72,1],[.15,1,.65,.15]);scale=interpolate(t,[0,.45,1],[.5,1,.5]);x=drift*Math.sin(Math.PI*t);y=interpolate(t,[0,.45,.72,1],[0,-.14*travel,.07*travel,0]);rotation=spin*t;break
    case 'FLAME_ORBIT':{const a=turn*t*Math.PI/180,r=size*.44*motion.distance;x=Math.cos(a)*r;y=Math.sin(a)*r;rotation=spin*t;break}
   }
   return {opacity,transform:[{translateX:x},{translateY:y},{scale},{rotate:`${rotation}deg`}]}
 },[motion,active,size,duration,box.width])
 return <View pointerEvents="none" style={{position:'absolute',left:box.centerX-box.width/2,top:box.centerY-box.height/2,width:box.width,height:box.height,opacity:item.opacity,transform:[{rotate:`${item.angle}deg`}]}}><Animated.Image accessible={false} source={{uri:item.assetUrl}} resizeMode="contain" style={[{width:box.width,height:box.height},animated]}/></View>
}
/** Original frame art and PNG layers remain intact. Built-in layers use a bounded shared native compositor budget. */
export function AvatarFrameArtLayer({frame,size,left,top,animate=false,priority}:{frame:FrameArt;size:number;left:number;top:number;animate?:boolean;priority?:number}){
 const focused=useIsFocused(),reduced=useReducedMotion(),layers=useMemo(()=>framePngOverlays(frame.effects),[frame.effects]),effects=useMemo(()=>normalizeFrameBuiltInEffects(frame.effects),[frame.effects]),uri=resolveMediaUrl(frame.imageUrl)
 const activeRequest=animate&&focused&&!reduced&&(effects.length>0||layers.some(p=>p.motion))
 const requestedPriority=priority??(size>=120?5:1),slot=useFrameEffectSlot(activeRequest,requestedPriority)
 // Small worn avatars use a reduced plan even when they are the sole active slot.
 const mode=slot==='full'&&requestedPriority<=1?'reduced':slot,seed=useMemo(()=>Array.from(frame.frameId).reduce((n,ch)=>(n*31+ch.charCodeAt(0))%100003,0),[frame.frameId])
 const plans=useMemo(()=>planFrameBuiltInEffects(effects,size,mode,seed),[effects,size,mode,seed])
 const masked=plans.some(plan=>plan.particles.some(p=>p.masked)),mask=useImage(masked&&uri?uri:null),clock=useSharedValue(0)
 const active=mode!=='off'&&effects.length>0
 useEffect(()=>{cancelAnimation(clock);clock.value=0;if(active)clock.value=withRepeat(withTiming(3600000,{duration:3600000,easing:Easing.linear}),-1,false);return()=>cancelAnimation(clock)},[active,clock])
 return <View pointerEvents="none" style={{position:'absolute',left,top,width:size,height:size,overflow:'visible'}}><AvatarFrameBuiltInEffects plans={plans} layer="BACK" size={size} clock={clock} maskImage={mask} mode={mode}/>{layers.filter(p=>p.layer==='BACK').map(p=><PngOverlay key={p.id} item={p} size={size} animate={mode!=='off'}/>) }{uri?<Image accessible={false} resizeMode="contain" source={{uri}} style={{width:size,height:size}}/>:null}{layers.filter(p=>p.layer==='FRONT').map(p=><PngOverlay key={p.id} item={p} size={size} animate={mode!=='off'}/>)}<AvatarFrameBuiltInEffects plans={plans} layer="FRONT" size={size} clock={clock} maskImage={mask} mode={mode}/></View>
}
