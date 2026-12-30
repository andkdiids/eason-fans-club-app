import {Canvas,Circle,Group,Image as SkiaImage,LinearGradient,Mask,Path,RadialGradient,Rect,SweepGradient,vec,useImage,type SkImage,type Transforms3d} from '@shopify/react-native-skia'
import {useDerivedValue,type SharedValue} from 'react-native-reanimated'
import {frameEffectMotion,type BuiltInEffect,type EffectPlan,type FrameEffectMode,type ParticlePlan} from '@/src/lib/avatar-frame-built-in-effects'

// Skia vectors reproduce the existing Web artwork without platform-dependent emoji.
const starPath='M 0 -48 L 9 -12 L 48 0 L 9 12 L 0 48 L -9 12 L -48 0 L -9 -12 Z'
const heartPath='M 0 38 C -13 24 -48 4 -48 -16 C -48 -45 -13 -49 0 -25 C 13 -49 48 -45 48 -16 C 48 4 13 24 0 38 Z'
const petalPath='M -42 41 C -50 -17 -8 -48 43 -43 C 47 7 15 49 -42 41 Z'
const flamePath='M 0 -48 C 10 -19 43 -8 35 20 C 28 44 -8 56 -29 30 C -50 4 -21 -17 -12 -38 C -12 -20 4 -7 0 -48 Z'
const diamondPath='M -26 -43 L 26 -43 L 50 -13 L 0 48 L -50 -13 Z'
const snowPath='M 0 -43 L 0 43 M -37 -21 L 37 21 M -37 21 L 37 -21 M -10 -32 L 0 -22 L 10 -32 M -10 32 L 0 22 L 10 32 M -34 -9 L -20 -12 L -25 -26 M 25 26 L 20 12 L 34 9 M -25 26 L -20 12 L -34 9 M 34 -9 L 20 -12 L 25 -26'

function ParticleArt({effect,p,asset}:{effect:BuiltInEffect;p:ParticlePlan;asset:SkImage|null}){
 const {color,secondaryColor}=effect
 if(asset)return <SkiaImage image={asset} x={-50} y={-50} width={100} height={100} fit="contain"/>
 if(effect.type==='COIN_RISE')return <Group><Circle cx={0} cy={0} r={47}><RadialGradient c={vec(-16,-20)} r={75} colors={[secondaryColor,color,'#a9690b']} positions={[0,.55,1]}/></Circle><Circle cx={0} cy={0} r={43} style="stroke" strokeWidth={5} color="#ffea96"/><Circle cx={0} cy={0} r={35} style="stroke" strokeWidth={3} color="#aa640c"/><Path path="M -19 -24 L 0 -4 L 19 -24 M 0 -4 L 0 25 M -19 4 L 19 4 M -19 15 L 19 15" style="stroke" strokeJoin="round" strokeCap="round" strokeWidth={6} color="#874905"/></Group>
 if(effect.type==='STAR_TWINKLE')return p.shape==='dot'?<Circle cx={0} cy={0} r={28} color={color}/>:p.shape==='cross'?<Path path="M -8 -47 L 8 -47 L 8 -8 L 47 -8 L 47 8 L 8 8 L 8 47 L -8 47 L -8 8 L -47 8 L -47 -8 L -8 -8 Z" color={color}/>:<Path path={starPath}><RadialGradient c={vec(0,0)} r={50} colors={[secondaryColor,color]}/></Path>
 if(effect.type==='DIAMOND_SHINE')return <Group><Path path={diamondPath}><SweepGradient c={vec(0,-6)} colors={['#fff',color,'#fff',secondaryColor,color,'#fff']}/></Path><Path path="M -50 -13 L 50 -13 M -26 -43 L -13 -13 L 0 48 L 13 -13 L 26 -43" style="stroke" strokeWidth={2.5} color={secondaryColor} opacity={.7}/></Group>
 if(effect.type==='SNOWFALL')return <Path path={snowPath} style="stroke" strokeCap="round" strokeWidth={6} color={color}/>
 if(effect.type==='PETAL_FALL')return <Path path={petalPath}><LinearGradient start={vec(-45,45)} end={vec(45,-45)} colors={[color,secondaryColor]}/></Path>
 if(effect.type==='FLOATING_NOTES')return <Group><Path path="M 7 26 L 7 -35 L 43 -45 L 43 -30 L 16 -22 L 16 26 Z" color={color}/><Circle cx={-7} cy={27} r={17} color={color}/></Group>
 if(effect.type==='RISING_HEARTS')return <Path path={heartPath}><LinearGradient start={vec(0,-48)} end={vec(0,42)} colors={[secondaryColor,color]}/></Path>
 if(effect.type==='FIREFLY_GLOW')return <Circle cx={0} cy={0} r={50}><RadialGradient c={vec(0,0)} r={50} colors={[secondaryColor,color,'transparent']} positions={[0,.23,.7]}/></Circle>
 if(effect.type==='FLAME_ORBIT')return <Group transform={[{rotate:Math.PI/4}]}><Path path={flamePath}><RadialGradient c={vec(5,25)} r={70} colors={[secondaryColor,color,'transparent']} positions={[0,.6,1]}/></Path></Group>
 if(effect.type==='RIBBON_FALL')return <Rect x={-20} y={-50} width={40} height={100}><LinearGradient start={vec(0,-50)} end={vec(0,50)} colors={[color,secondaryColor,color]}/></Rect>
 return null
}
function MovingParticle({effect,p,asset,clock}:{effect:BuiltInEffect;p:ParticlePlan;asset:SkImage|null;clock:SharedValue<number>}){
 const transform=useDerivedValue<Transforms3d>(()=>{const v=frameEffectMotion(p,clock.value);return [{translateX:p.x+v.x},{translateY:p.y+v.y},{rotate:v.rotation*Math.PI/180},{scale:v.scale*p.size/100},{scaleX:Math.max(.035,Math.abs(Math.cos(v.tiltY*Math.PI/180)))},{scaleY:Math.max(.035,Math.abs(Math.cos(v.tiltX*Math.PI/180)))}]})
 const opacity=useDerivedValue(()=>effect.opacity*frameEffectMotion(p,clock.value).opacity)
 return <Group transform={transform} opacity={opacity}><ParticleArt effect={effect} p={p} asset={asset}/></Group>
}
function ParticleLayer({plan,clock}:{plan:EffectPlan;clock:SharedValue<number>}){
 // Custom public particle artwork is fetched at most once per effect, never per particle.
 const image=useImage(plan.effect.assetUrl)
 if(plan.effect.assetUrl&&!image)return null // Preserve configured art; never flash a substitute glyph.
 return <>{plan.particles.map(p=><MovingParticle key={p.index} effect={plan.effect} p={p} asset={image} clock={clock}/>)}</>
}
function Field({plan,size,clock,maskImage}:{plan:EffectPlan;size:number;clock:SharedValue<number>;maskImage:SkImage|null}){
 const effect=plan.effect,p=plan.particles[0],type=effect.type
 const transform=useDerivedValue<Transforms3d>(()=>{const v=frameEffectMotion(p,clock.value);return [{translateX:p.x+(type==='METAL_SWEEP'?v.x*size:v.x)},{translateY:p.y+v.y},{rotate:v.rotation*Math.PI/180},{scale:v.scale*(type==='BREATHING_GLOW'?effect.size:1)}]})
 const opacity=useDerivedValue(()=>effect.opacity*frameEffectMotion(p,clock.value).opacity)
 const sweepStart=Math.min(.997,Math.max(0,1-effect.length*70/360)),sweepWidth=Math.min(.997,Math.max(sweepStart,1-effect.width*4/360))
 const body=type==='LIGHT_ORBIT'?<Rect x={-size} y={-size} width={size*2} height={size*2}><SweepGradient c={vec(0,0)} colors={['transparent','transparent',effect.color,effect.secondaryColor,'transparent']} positions={[0,sweepStart,sweepWidth,.997,1]}/></Rect>:type==='AURORA_FLOW'?<Rect x={-size} y={-size} width={size*2} height={size*2}><SweepGradient c={vec(0,0)} colors={['transparent',effect.color,effect.secondaryColor,'transparent',effect.color,'transparent','transparent']} positions={[0,.15,.32,.45,.65,.9,1]}/></Rect>:type==='METAL_SWEEP'?<Rect x={-size} y={-size} width={size*2} height={size*2}><LinearGradient start={vec(-size,size*.45)} end={vec(size,-size*.45)} colors={['transparent','transparent',effect.color,effect.secondaryColor,'#fff','transparent',effect.secondaryColor,'transparent','transparent']} positions={[0,.35,.43,.47,.49,.52,.55,.61,1]}/></Rect>:<Group><Circle cx={0} cy={0} r={size*.49} style="stroke" strokeWidth={Math.max(1,Math.min(effect.glowRadius,8))} color={effect.secondaryColor} opacity={.18}/><Circle cx={0} cy={0} r={size*.49} style="stroke" strokeWidth={type==='ENERGY_PULSE'?2:1} color={effect.color}/>{type==='WATER_RIPPLE'?<Circle cx={0} cy={0} r={size*.49+3} style="stroke" strokeWidth={1} color={effect.secondaryColor}/>:null}</Group>
 const rendered=<Group transform={transform} opacity={opacity}>{body}</Group>
 // Fail closed if the alpha mask is unavailable, never draw a sweep over the user's face.
 return p.masked?(maskImage?<Mask mode="alpha" mask={<SkiaImage image={maskImage} x={0} y={0} width={size} height={size} fit="contain"/>}>{rendered}</Mask>:null):rendered
}
export function AvatarFrameBuiltInEffects({plans,layer,size,clock,maskImage,mode}:{plans:EffectPlan[];layer:'BACK'|'FRONT';size:number;clock:SharedValue<number>;maskImage:SkImage|null;mode:FrameEffectMode}){
 const visible=plans.filter(plan=>plan.effect.layer===layer);if(mode==='off'||!visible.length)return null
 const margin=10
 return <Canvas pointerEvents="none" accessible={false} style={{position:'absolute',left:-margin,top:-margin,width:size+margin*2,height:size+margin*2}}><Group transform={[{translateX:margin},{translateY:margin}]}>{visible.map((plan,i)=>plan.particles[0].field?<Field key={`${plan.effect.type}-${i}`} plan={plan} size={size} clock={clock} maskImage={maskImage}/>:<ParticleLayer key={`${plan.effect.type}-${i}`} plan={plan} clock={clock}/>)}</Group></Canvas>
}
