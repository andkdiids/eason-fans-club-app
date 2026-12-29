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
