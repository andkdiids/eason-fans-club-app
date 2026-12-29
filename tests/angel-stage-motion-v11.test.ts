import assert from 'node:assert/strict'
import test from 'node:test'
import { moveRackWithScroll, rackPlacement, rackUiTranslation, rackDragOffset, parseRackPanEvent } from '../src/lib/angel-stage-layout'
import { rackOrbitAngle, rackOrbitPose, type RackPose } from '../src/lib/angel-rack-orbit'

const root={x:0,y:0,width:390,height:780}
const list={x:0,y:82,width:390,height:698}
const rack={x:16,y:178,width:358,height:278}
test('scroll positions rack pixels with native frame only; HTML remains unchanged',()=>{
  const geometry={root,list,rack}
  const initial=rackPlacement(geometry,false)
  for(let dy=-75;dy<430;dy+=3){
    const placed=rackPlacement(moveRackWithScroll(geometry,dy),false)
    assert.deepEqual(placed.viewport,initial.viewport)
    assert.equal(placed.inner.x+placed.outer.x,rack.x)
    assert.equal(placed.inner.y+placed.outer.y,rack.y-dy)
    assert.equal(placed.inner.width,root.width)
    assert.equal(placed.inner.height,root.height)
  }
})
test('clipped offscreen rack stays sized, full draw freezes anchor and full origin',()=>{
  const geometry={root,list,rack}
  const frozen=rackPlacement(geometry,true).fullRack
  const snapshot=rackPlacement(geometry,true,frozen)
  for(const dy of [-140,0,92,400]){
    const current=rackPlacement(moveRackWithScroll(geometry,dy),true,frozen)
    assert.deepEqual(current.viewport,snapshot.viewport)
    assert.deepEqual(current.outer,root)
    assert.deepEqual(current.inner,{x:0,y:0,width:390,height:780})
  }
  const outside=rackPlacement(moveRackWithScroll(geometry,600),false)
  assert.equal(outside.visible,false)
  assert.equal(outside.inner.width,390)
})
test('manual vertical rack translation drives only bounded native list offset',()=>{
  assert.equal(rackDragOffset(50,-120,380),170)
  assert.equal(rackDragOffset(170,60,380),110)
  assert.equal(rackDragOffset(10,200,380),0)
  assert.equal(rackDragOffset(300,-200,380),380)
  assert.equal(rackDragOffset(0,-100,0),0)
  assert.equal(rackDragOffset(0,NaN,380),null)
  assert.equal(rackDragOffset(0,10,-1),null)
})
test('rack bridge rejects invalid phases, identifiers, and unbounded translations',()=>{
  const e={type:'rack-pan',phase:'move',id:7,translation:-120}
  assert.deepEqual(parseRackPanEvent(e),e)
  for(const value of [null,[],{...e,phase:'draw'},{...e,id:-1},{...e,id:1.1},{...e,translation:Infinity},{...e,translation:4097},{...e,phase:'begin'}])assert.equal(parseRackPanEvent(value),null)
  assert.ok(parseRackPanEvent({...e,phase:'begin',translation:0}))
  assert.ok(parseRackPanEvent({...e,phase:'end',translation:0}))
})
const idle:RackPose={x:0,y:0,z:0,pitch:-10,yaw:0,roll:0,layer:90,depth:0,sign:0}
test('actual rack spin angle makes exactly one forward revolution with no reversals',()=>{
  let prev=-1
  for(let i=0;i<=600;i++){
    const v=rackOrbitAngle(i/600)
    assert.ok(v>=prev)
    prev=v
  }
  assert.equal(rackOrbitAngle(0),0)
  assert.ok(Math.abs(rackOrbitAngle(1)-Math.PI*2)<1e-10)
  assert.ok(rackOrbitAngle(.5)>rackOrbitAngle(.25))
})
test('each mounted card travels a ring in 3D, spreads into four quadrants then returns to the idle pose',()=>{
  const values=Array.from({length:300},(_,i)=>rackOrbitPose(i/300,0,0,10,idle))
  assert.ok(values.some(p=>p.x>70))
  assert.ok(values.some(p=>p.x< -70))
  assert.ok(values.some(p=>p.z< -180))
  assert.ok(values.some(p=>p.y< -27))
  assert.deepEqual(rackOrbitPose(0,0,0,10,idle),idle)
  assert.deepEqual(rackOrbitPose(1,0,0,10,idle),idle)
  assert.deepEqual(rackOrbitPose(.5,0,0,1,idle),idle)
  for(const v of values)for(const n of Object.values(v))assert.ok(Number.isFinite(n))
})

test('continuous native scroll drives the same relative rack position regardless of JS delivery or direction',()=>{
  for(const width of [320,360,390])for(const height of [720,800,836]){
    const measured=73.25,anchor=height*.36,widthInset=width-32
    const nextOffsets=[0,4,18,55,90,137,214,330,410,355,210,83,18,0,-12,0]
    for(const offset of nextOffsets){
      const rackY=anchor+rackUiTranslation(measured,offset,false)
      const siblingY=anchor+278+measured-offset
      assert.ok(Math.abs(siblingY-rackY-278)<1e-7)
      assert.ok(widthInset>0)
      assert.equal(rackUiTranslation(measured,offset,true),0)
    }
  }
})