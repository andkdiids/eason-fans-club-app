import assert from 'node:assert/strict'
import test from 'node:test'
import {FRAME_BUILT_IN_EFFECT_TYPES,normalizeFrameBuiltInEffects,planFrameBuiltInEffects,frameEffectMotion,allocateFrameEffectModes} from '../src/lib/avatar-frame-built-in-effects'

test('native effect projection accepts the Web types and clamps untrusted config',()=>{
 const asset='https://safe.cos.ap-guangzhou.myqcloud.com/avatar-frame-particles/2026-12/'+ 'a'.repeat(36)+'.png'
 const effects=normalizeFrameBuiltInEffects({enabled:true,effects:FRAME_BUILT_IN_EFFECT_TYPES.map((type,i)=>({type,layer:i%2===0?'BACK':'FRONT',speed:999,count:100,opacity:0,offsetX:-500,color:'url(unsafe)',assetUrl:i===0?asset:'https://other.invalid/image.png'}))})
 assert.equal(effects.length,16);assert.equal(effects[0].assetUrl,asset);assert.equal(effects[1].assetUrl,null)
 for(const e of effects){assert.equal(e.speed,4);assert.equal(e.count,24);assert.equal(e.opacity,.05);assert.equal(e.offsetX,-50);assert.equal(e.color,'#f4c95d')}
 assert.deepEqual(normalizeFrameBuiltInEffects({enabled:false,effects}),[]);assert.deepEqual(normalizeFrameBuiltInEffects({enabled:true,effects:[{type:'UNSUPPORTED'},{type:'COIN_RISE',enabled:false}]}),[])
})
test('Web-derived deterministic particle plan preserves budget and mask/plane distinctions',()=>{
 const effects=normalizeFrameBuiltInEffects({enabled:true,effects:FRAME_BUILT_IN_EFFECT_TYPES.map(type=>({type,count:24}))})
 const full=planFrameBuiltInEffects(effects,128,'full',123),reduced=planFrameBuiltInEffects(effects,128,'reduced',123)
 assert.deepEqual(full,planFrameBuiltInEffects(effects,128,'full',123));assert.equal(full.length,16);assert.equal(reduced.length,3);assert.deepEqual(planFrameBuiltInEffects(effects,128,'off',123),[])
 assert.ok(full.flatMap(e=>e.particles).filter(p=>!p.field).length<=48);assert.ok(reduced.flatMap(e=>e.particles).filter(p=>!p.field).length<=8)
 assert.deepEqual(full.flatMap(e=>e.particles).filter(p=>p.masked).map(p=>p.type),['LIGHT_ORBIT','METAL_SWEEP','AURORA_FLOW'])
})
test('all 16 animation trajectories are finite and time-dependent with bounded opacity',()=>{
 const plans=planFrameBuiltInEffects(normalizeFrameBuiltInEffects({enabled:true,effects:FRAME_BUILT_IN_EFFECT_TYPES.map(type=>({type}))}),128,'full',123)
 for(const plan of plans){const p=plan.particles[0],samples=[0,.13,.32,.55,.78,.99].map(t=>frameEffectMotion({...p,phase:0},p.cycle*1000*t));assert.ok(new Set(samples.map(x=>JSON.stringify(x))).size>1,plan.effect.type);for(const s of samples){assert.ok(Object.values(s).every(Number.isFinite));assert.ok(s.opacity>=0&&s.opacity<=1);assert.ok(s.scale>0)}}
})

test('native global compositor budget keeps the priority preview full, two reduced, and all background slots off',()=>{
 assert.deepEqual(allocateFrameEffectModes([1],true),['full'])
 assert.deepEqual(allocateFrameEffectModes([1,1,2,1,1],true),['reduced','reduced','full','off','off'])
 assert.deepEqual(allocateFrameEffectModes([1,1,2,1],false),['off','off','off','off'])
 assert.deepEqual(allocateFrameEffectModes([],true),[])
})
