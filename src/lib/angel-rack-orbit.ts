export type RackPose = { x: number; y: number; z: number; pitch: number; yaw: number; roll: number; layer: number; depth: number; sign: number }
const limit01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (v: number) => { const p = limit01(v); return p*p*(3-2*p) }
const lerp = (from: number, to: number, ratio: number) => from+(to-from)*ratio

// A complete, forward-only revolution; acceleration and braking have zero end velocity.
export function rackOrbitAngle(progress: number) {
  const p=limit01(progress), turn=2*Math.PI
  return turn*p-Math.sin(turn*p)
}
export function rackOrbitPose(progress: number, index: number, center: number, count: number, idle: RackPose): RackPose {
  if(count<2||progress<=0||progress>=1)return idle
  const p=limit01(progress)
  const blend=smooth(Math.min(p/.16,(1-p)/.19))
  const angle=(index-center)*Math.PI*2/count+rackOrbitAngle(p)
  const front=Math.cos(angle), side=Math.sin(angle), behind=1-front
  const orbitYaw=Math.atan2(side,front)*180/Math.PI
  return {
    x:lerp(idle.x,side*92,blend), y:lerp(idle.y,-behind*16,blend),
    z:lerp(idle.z,-behind*102,blend), pitch:lerp(idle.pitch,-10-behind*8,blend),
    yaw:lerp(idle.yaw,orbitYaw,blend), roll:lerp(idle.roll,-side*5,blend),
    layer:lerp(idle.layer,90-behind*34,blend), depth:lerp(idle.depth,behind*2.2,blend),
    sign:lerp(idle.sign,side,blend),
  }
}

// Waiting is a result-independent loop. A committed reveal starts at the same
// rotation phase, so the network does not create a stationary gap or restart.
export function pendingRackOrbitElapsed(startedAt:number, now:number, flipSeconds:number) {
  if(!Number.isFinite(startedAt)||startedAt<=0||!Number.isFinite(now)||!Number.isFinite(flipSeconds)||flipSeconds<=0)return 0
  return (Math.max(0,now-startedAt)/1000)%flipSeconds
}

export type DrawOpticsViewport = { left:number; top:number; width:number; height:number; viewWidth:number; viewHeight:number; phoneWidth:number }
const between = (min:number, value:number, max:number) => Math.max(min,Math.min(value,max))

/** Matches .flyingCase's CSS border-box/center-origin transform without any
 * measured layout reads in the animation loop; all values are CSS pixels. */
export function drawOpticsGeometry(v:DrawOpticsViewport, lift:number, hinge:number) {
  const p=limit01(lift)
  const nominal=between(125,v.phoneWidth*.31,196)
  const nominalHeight=between(106,v.phoneWidth*.26,168)
  const target=Math.min(310,v.phoneWidth*.70,v.viewHeight*.50)
  const scale=lerp(.68,Math.max(1.16,target/nominal),p)
  const centerX=lerp(v.left+v.width*.5,v.viewWidth*.5,p)
  const centerY=lerp(v.top+v.height*.59,v.viewHeight*.45,p)+(1-p)*68
  const width=nominal*scale,height=nominalHeight*scale,diameter=width*.76
  return { x:centerX,y:centerY-height*.45+diameter*(.5-.22*hinge),size:diameter*(1+hinge*.15) }
}
