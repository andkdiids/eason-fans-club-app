import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { planStagePresentation } from '../src/lib/angel-stage-presentation'

test('large content is emitted only on actual static changes; scrolling controls never re-ack viewport',()=>{
  const huge='synthetic prize data'.repeat(10000),v='viewport-1'
  assert.deepEqual(planStagePresentation(null,0,huge,'paused',v),{type:'none'})
  const first=planStagePresentation(null,1,huge,'paused',v)
  assert.equal(first.type,'full')
  if(first.type!=='full')return
  assert.equal(first.ackViewport,true);assert.equal(first.state.revision,1);assert.equal(first.state.seq,0)
  assert.deepEqual(planStagePresentation(first.state,1,huge,'paused',v),{type:'none'})
  const changed=planStagePresentation(first.state,1,huge,'scrolling',v)
  if(changed.type!=='controls')throw Error('expected controls')
  assert.equal(changed.state.revision,1);assert.equal(changed.state.seq,1);assert.equal(changed.ackViewport,false)
  const stopped=planStagePresentation(changed.state,1,huge,'active',v)
  if(stopped.type!=='controls')throw Error('expected controls')
  assert.equal(stopped.state.seq,2)
  const draw=planStagePresentation(stopped.state,1,'receipt-data','active',v)
  if(draw.type!=='full')throw Error('expected full draw')
  assert.equal(draw.ackViewport,false);assert.equal(draw.state.seq,0);assert.equal(draw.state.revision,2)
  const geometry=planStagePresentation(draw.state,1,'receipt-data','active','viewport-2')
  if(geometry.type!=='full')throw Error('expected full geometry')
  assert.equal(geometry.ackViewport,true)
  const reload=planStagePresentation(geometry.state,2,'receipt-data','paused','viewport-3')
  assert.equal(reload.type,'full')
  if(reload.type!=='full')return
  assert.equal(reload.ackViewport,true);assert.equal(reload.state.controls,'paused')
})

test('renderer trusts only bool controls from matching revision/session; full state preserves equivalent assets',()=>{
  const surface=readFileSync('renderer/angel/surface.jsx.source','utf8')
  assert.match(surface,/revision<currentRevision/)
  assert.match(surface,/control.session!==currentSession\|\|seq<=controlSeq/)
  assert.match(surface,/pendingControl.revision===revision&&pendingControl.control.session===state.session/)
  const controls=surface.slice(surface.indexOf('window.presentation='),surface.indexOf('window.dismissReceipt='))
  assert.doesNotMatch(controls,/motionAssets.clear|dataset.full|setProperty\('--rack-/)
  assert.match(controls,/currentState=\{\.\.\.currentState,paused,scrolling,waiting\}/)
  const bridge=readFileSync('src/components/angel-gift/WebStage.tsx','utf8')
  assert.match(bridge,/window.presentation\(\$\{controlPayload\},\$\{revision\},\$\{seq\}\)/)
  assert.match(bridge,/onLoadStart=\{\(\)=>\{sentPresentation.current=null/)
})