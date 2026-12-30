/** Native-safe projection of the existing Web avatar-frame effect contract.
 * No effect can affect ownership, payment, or the underlying frame image.
 * Values, URL allowlist, jitter, per-effect particle count and phases follow Web.
 */
export const FRAME_BUILT_IN_EFFECT_TYPES = ['COIN_RISE','STAR_TWINKLE','LIGHT_ORBIT','METAL_SWEEP','DIAMOND_SHINE','BREATHING_GLOW','SNOWFALL','PETAL_FALL','FLOATING_NOTES','RISING_HEARTS','FIREFLY_GLOW','FLAME_ORBIT','ENERGY_PULSE','WATER_RIPPLE','AURORA_FLOW','RIBBON_FALL'] as const
export type BuiltInEffectType=typeof FRAME_BUILT_IN_EFFECT_TYPES[number]
export type FrameEffectMode='off'|'reduced'|'full'
export type BuiltInEffect={type:BuiltInEffectType;layer:'BACK'|'FRONT';color:string;secondaryColor:string;speed:number;duration:number;count:number;spawnRate:number;size:number;sizeMin:number;sizeMax:number;opacity:number;glow:number;glowRadius:number;length:number;width:number;spawn:'left'|'right'|'bottom'|'both';starShape:'mixed'|'star'|'cross'|'dot';offsetX:number;offsetY:number;distance:number;rotation:number;direction:1|-1;interval:number;assetUrl:string|null}
const types=new Set<string>(FRAME_BUILT_IN_EFFECT_TYPES)
const fields=new Set<BuiltInEffectType>(['LIGHT_ORBIT','METAL_SWEEP','BREATHING_GLOW','ENERGY_PULSE','WATER_RIPPLE','AURORA_FLOW'])
const masks=new Set<BuiltInEffectType>(['LIGHT_ORBIT','METAL_SWEEP','AURORA_FLOW'])
const hex=/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const particleAsset=/^https:\/\/[a-z0-9-]+\.cos\.[a-z0-9-]+\.myqcloud\.com\/avatar-frame-particles\/\d{4}-\d{2}\/[a-f0-9-]{36}\.png$/i
const object=(v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null
function clamp(v:unknown,lo:number,hi:number,fallback:number){if(typeof v!=='number'&&typeof v!=='string')return fallback;const n=Number(v);return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):fallback}
function color(v:unknown,fallback:string){return typeof v==='string'&&hex.test(v)?v:fallback}
export function normalizeFrameBuiltInEffects(input:unknown):BuiltInEffect[]{
 const root=object(input);if(!root||root.enabled!==true||!Array.isArray(root.effects))return []
 return root.effects.slice(0,16).flatMap(raw=>{const e=object(raw);if(!e||e.enabled===false||typeof e.type!=='string'||!types.has(e.type))return []
 return [{type:e.type as BuiltInEffectType,layer:e.layer==='BACK'?'BACK':'FRONT',color:color(e.color,'#f4c95d'),secondaryColor:color(e.secondaryColor,'#fff1ad'),
 speed:clamp(e.speed,.2,4,1),duration:clamp(e.duration,.4,20,4),count:Math.round(clamp(e.count,1,24,8)),spawnRate:clamp(e.spawnRate,.1,8,1),size:clamp(e.size,.2,2,1),sizeMin:clamp(e.sizeMin,.2,2,.7),sizeMax:clamp(e.sizeMax,.2,2.5,1.2),opacity:clamp(e.opacity,.05,1,.8),glow:clamp(e.glow,0,2,.8),glowRadius:clamp(e.glowRadius,0,24,6),length:clamp(e.length,.1,2,1),width:clamp(e.width,.1,2,1),spawn:e.spawn==='left'||e.spawn==='right'||e.spawn==='bottom'?e.spawn:'both',starShape:e.starShape==='star'||e.starShape==='cross'||e.starShape==='dot'?e.starShape:'mixed',offsetX:clamp(e.offsetX,-50,50,0),offsetY:clamp(e.offsetY,-50,50,0),distance:clamp(e.distance,.1,2,1),rotation:clamp(e.rotation,-720,720,0),direction:e.direction===-1?-1:1,interval:clamp(e.interval,.1,10,1),assetUrl:typeof e.assetUrl==='string'&&e.assetUrl.length<=512&&particleAsset.test(e.assetUrl)?e.assetUrl:null} as BuiltInEffect]
 })
}
export type ParticlePlan={index:number;type:BuiltInEffectType;field:boolean;masked:boolean;shape:'star'|'cross'|'dot';x:number;y:number;size:number;travel:number;drift:number;spin:number;turn:number;angle:number;orbit:number;cycle:number;phase:number}
export type EffectPlan={effect:BuiltInEffect;particles:ParticlePlan[]}
export function planFrameBuiltInEffects(effects:BuiltInEffect[],size:number,mode:FrameEffectMode,seed:number):EffectPlan[]{
 if(mode==='off'||!Number.isFinite(size)||size<=0||!Number.isFinite(seed))return []
 const reduced=mode==='reduced',visible=effects.slice(0,reduced?3:16),limit=Math.max(1,Math.floor((reduced?8:48)/Math.max(1,visible.filter(e=>!fields.has(e.type)).length)))
 return visible.map((e,i)=>{const field=fields.has(e.type),count=field?1:Math.min(reduced?4:24,limit,e.count)
 return {effect:e,particles:Array.from({length:count},(_,index)=>{const s=seed+i*97;const random=(salt:number)=>{const v=Math.sin(s+index*93.17+salt*71.3)*43758.5453;return v-Math.floor(v)}
 const side=e.spawn==='left'?-1:e.spawn==='right'?1:(index+s)%2?1:-1,angle=(index+random(1)*.65)*Math.PI*2/count,radius=41+random(2)*8
 const rise=['COIN_RISE','RISING_HEARTS','FLOATING_NOTES'].includes(e.type),fall=['SNOWFALL','PETAL_FALL','RIBBON_FALL'].includes(e.type)
 const x=rise||fall?50+side*(e.spawn==='bottom'?12+random(3)*28:36+random(3)*11):50+Math.cos(angle)*radius
 const y=rise?85+random(4)*11:fall?4+random(4)*10:50+Math.sin(angle)*radius
 const travel=size*e.distance*(.66+random(5)*.26),scale=e.size*(e.sizeMin+random(6)*(e.sizeMax-e.sizeMin))
 const cycle=Math.max(1.6,(e.duration+e.interval/(field?1:e.spawnRate))/e.speed*(field?1:.85+random(7)*.3)*(reduced?1.35:1))
 const shape=e.starShape==='mixed'?(['star','cross','dot'] as const)[index%3]:e.starShape
 return {index,type:e.type,field,masked:masks.has(e.type),shape,x:size*((field||e.type==='FLAME_ORBIT'?50:x)+e.offsetX)/100,y:size*((field||e.type==='FLAME_ORBIT'?50:y)+e.offsetY)/100,size:Math.min(26,Math.max(5,size*.105))*scale*(e.type==='STAR_TWINKLE'&&shape==='dot'?.45:1),travel,drift:side*size*(.035+random(9)*.07),spin:e.rotation*cycle,turn:360*e.direction,angle,orbit:size*.44*e.distance,cycle,phase:(index+random(8)*.85)/count}
 })}
 })
}
function curve(t:number,keys:number[],values:number[]){'worklet';if(t<=keys[0])return values[0];for(let i=1;i<keys.length;i++)if(t<=keys[i])return values[i-1]+(values[i]-values[i-1])*(t-keys[i-1])/(keys[i]-keys[i-1]);return values[values.length-1]}
export type EffectMotion={x:number;y:number;scale:number;rotation:number;opacity:number;tiltX:number;tiltY:number}
/** One monotonic clock can drive all particles. Values are CSS keyframes ported into a worklet. */
export function frameEffectMotion(p:ParticlePlan,elapsedMs:number):EffectMotion{
 'worklet'
 const t=((elapsedMs/(p.cycle*1000)+p.phase)%1+1)%1,spin=p.spin,drift=p.drift,travel=p.travel
 let x=0,y=0,scale=1,rotation=0,opacity=1,tiltX=0,tiltY=0
 switch(p.type){
 case 'COIN_RISE':opacity=curve(t,[0,.13,.43,.9,1],[0,1,1,0,0]);x=curve(t,[0,.43,.9,1],[0,drift,-.45*drift,-.45*drift]);y=curve(t,[0,.43,.9,1],[0,-.45*travel,-travel,-travel]);scale=curve(t,[0,.43,.9,1],[.5,1,.28,.28]);rotation=curve(t,[0,.43,.9,1],[0,.45*spin,spin,spin]);tiltY=curve(t,[0,.43,.9,1],[0,315,720,720]);break
 case 'STAR_TWINKLE':opacity=curve(t,[0,.32,.6,.72,1],[.05,1,.25,.85,.05]);scale=curve(t,[0,.32,.6,1],[.35,1.35,.6,.35]);rotation=curve(t,[0,.32,1],[0,25+spin,0]);y=curve(t,[0,.32,1],[0,-.035*travel,0]);break
 case 'DIAMOND_SHINE':opacity=curve(t,[0,.52,.74,1],[.2,.2,1,.2]);scale=curve(t,[0,.52,.74,1],[.65,.65,1.28,.65]);rotation=curve(t,[0,.52,.74,1],[0,0,spin,0]);tiltY=curve(t,[0,.52,.74,1],[0,0,180,0]);y=curve(t,[0,.52,.74,1],[0,0,-.04*travel,0]);break
 case 'LIGHT_ORBIT':case 'AURORA_FLOW':rotation=p.turn*t;break
 case 'METAL_SWEEP':x=curve(t,[0,.15,.78,1],[-.95,-.95,.95,.95]);break
 case 'BREATHING_GLOW':{const c=.5-.5*Math.cos(2*Math.PI*t);opacity=.12+.88*c;scale=.91+.11*c;break}
 case 'ENERGY_PULSE':opacity=curve(t,[0,.7,.78,.99,1],[0,0,1,0,0]);scale=curve(t,[0,.7,.99,1],[.87,.87,1.12,.87]);break
 case 'WATER_RIPPLE':opacity=curve(t,[0,.25,1],[0,.88,0]);scale=.78+.38*t;break
 case 'SNOWFALL':opacity=curve(t,[0,.2,.72,1],[0,1,1,0]);x=curve(t,[0,.45,1],[0,drift,0]);y=travel*t;rotation=curve(t,[0,.45,1],[0,80,180+spin]);break
 case 'PETAL_FALL':opacity=curve(t,[0,.13,.78,1],[0,1,1,0]);x=curve(t,[0,.6,1],[0,drift,0]);y=travel*t;rotation=curve(t,[0,.6,1],[0,145,290+spin]);tiltX=curve(t,[0,.6,1],[0,145,300]);break
 case 'FLOATING_NOTES':opacity=curve(t,[0,.25,.68,1],[0,1,1,0]);x=curve(t,[0,.4,1],[0,drift,0]);y=-travel*t;rotation=curve(t,[0,.4,1],[0,24,-26+spin]);break
 case 'RISING_HEARTS':opacity=curve(t,[0,.2,.6,1],[0,1,1,0]);x=drift*t;y=-travel*t;scale=.4+.95*t;rotation=spin*t;break
 case 'FIREFLY_GLOW':opacity=curve(t,[0,.45,.72,1],[.15,1,.65,.15]);scale=curve(t,[0,.45,1],[.5,1,.5]);x=curve(t,[0,.45,.72,1],[0,drift,0,0]);y=curve(t,[0,.45,.72,1],[0,-.14*travel,.07*travel,0]);rotation=curve(t,[0,.45,1],[0,spin,0]);break
 case 'FLAME_ORBIT':{const a=p.angle+p.turn*t*Math.PI/180;x=Math.cos(a)*p.orbit;y=Math.sin(a)*p.orbit;rotation=spin*t+p.turn*t+p.angle*180/Math.PI;break}
 case 'RIBBON_FALL':opacity=curve(t,[0,.12,.79,1],[0,1,1,0]);x=drift*t;y=travel*t;rotation=(300+spin)*t;tiltX=630*t;break
 }
 return {x,y,scale,rotation,opacity,tiltX,tiltY}
}
/** Worn avatar eligibility includes ordinary 18–58dp list, comment and profile avatars.
 * The shared allocator still caps moving avatars; the explicit preview ranks above these. */
export function wornAvatarEffectPriority(avatarSize:number):number{
 return avatarSize>=120?4:avatarSize>=56?3:avatarSize>=32?2:1
}
/** Higher-priority detail previews win; when none are open, a single normal
 * large profile may still receive full quality. Stable ties use mount order. */
export function allocateFrameEffectModes(priorities:readonly number[],foreground:boolean):FrameEffectMode[]{
 const modes:FrameEffectMode[]=priorities.map(()=> 'off');if(!foreground)return modes
 const sorted=priorities.map((priority,index)=>({priority,index})).sort((a,b)=>b.priority-a.priority||a.index-b.index)
 for(let i=0;i<Math.min(3,sorted.length);i++)modes[sorted[i].index]=i===0?'full':'reduced'
 return modes
}
