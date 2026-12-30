import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {stageHandoffPresentation} from '../src/lib/angel-stage-presentation'
import {drawOpticsGeometry} from '../src/lib/angel-rack-orbit'

const scope='account-1:campaign-1'
test('cold and warm full stage cannot cover the painted idle rack before commit plus paint',()=>{
 const base={full:true,committed:false,geometry:true,paintedScope:scope,scope}
 for(const state of [base,{...base,committed:true,paintedScope:null},{...base,committed:true,paintedScope:'account-2:campaign-1'},{...base,committed:true,geometry:false}]){
  assert.deepEqual(stageHandoffPresentation(state),{fullVisible:false,idleVisible:true,idlePaused:true})
 }
 assert.deepEqual(stageHandoffPresentation({...base,committed:true}),{fullVisible:true,idleVisible:false,idlePaused:true})
 // failure / receipt dismissal never remounts the idle stage or retains the receipt overlay.
 assert.deepEqual(stageHandoffPresentation({...base,full:false}),{fullVisible:false,idleVisible:true,idlePaused:false})
})
test('equivalent optics geometry retains original CSS width/height and center-origin transform',()=>{
 for(const phoneWidth of [320,360,390,430])for(const viewHeight of [640,720,836]){
  const v={left:16,top:150,width:phoneWidth-32,height:278,viewWidth:phoneWidth,viewHeight,phoneWidth}
  for(let i=0;i<=100;i++){
   const p=i/100,hinge=p*.87
   const nominal=Math.max(125,Math.min(196,phoneWidth*.31)),nominalHeight=Math.max(106,Math.min(168,phoneWidth*.26))
   const fullScale=Math.max(1.16,Math.min(310,phoneWidth*.7,viewHeight*.5)/nominal)
   const scale=.68+(fullScale-.68)*p
   const left=v.left+v.width*.5+(v.viewWidth*.5-v.left-v.width*.5)*p-nominal*scale*.5
   const top=v.top+v.height*.59+(v.viewHeight*.45-v.top-v.height*.59)*p+(1-p)*68-nominalHeight*scale*.5
   const width=nominal*scale,height=nominalHeight*scale,diameter=width*.76
   const result=drawOpticsGeometry(v,p,hinge)
   assert.ok(Math.abs(result.x-(left+width*.5))<1e-9)
   assert.ok(Math.abs(result.y-(top+height*.05+diameter*(.5-.22*hinge)))<1e-9)
   assert.ok(Math.abs(result.size-diameter*(1+hinge*.15))<1e-9)
  }
 }
})
test('full renderer acknowledges only after committed Surface and leaves no layout reads in optical hot path',()=>{
 const surface=readFileSync('renderer/angel/surface.jsx.source','utf8')
 const optic=readFileSync('renderer/angel/draw-optics.ts.source','utf8')
 const css=readFileSync('renderer/angel/viewport.css.source','utf8')
 const host=readFileSync('src/components/angel-gift/WebStageHost.tsx','utf8')
 const builder=readFileSync('renderer/angel/build.cjs','utf8')
 const bridge=readFileSync('src/components/angel-gift/WebStage.tsx','utf8')
 assert.match(surface,/useLayoutEffect\(\(\)=>\{\s*if\(!viewportAck\)return/)
 assert.match(surface,/requestAnimationFrame\(\(\)=>\{second=requestAnimationFrame\(\(\)=>send\(\{type:'viewport',revision:viewportAck\}\)\)/)
 assert.match(surface,/viewportAck:typeof viewportAck==='string'\?viewportAck:currentState\?\.viewportAck/)
 assert.doesNotMatch(optic,/getBoundingClientRect|\.clientWidth|\.clientHeight/)
 assert.match(optic,/if\(dirty\)ctx.clearRect\(dirty.left,dirty.top,dirty.size,dirty.size\)/)
 assert.match(css,/@keyframes drawBackdropIn \{from\{opacity:0\}to\{opacity:1\}\}/)
 assert.match(host,/committed,geometry/)
 assert.match(host,/pointerEvents=\{fullVisible\?"auto":"none"\}/)
 assert.match(bridge,/if\(!full\|\|!session\|\|painted\|\|!active\|\|!focused\)return/)
 assert.match(bridge,/failedReceipt.current=session;failureRef.current\(\)/)
 assert.match(builder,/Boolean\(key\)\|\|\(full&&waiting\)/)
})

test('Android CD confirmation remains in the screen window and waiting does not overlap the live WebView',()=>{
 const screen=readFileSync('src/components/AngelGiftScreen.tsx','utf8')
 const host=readFileSync('src/components/angel-gift/WebStageHost.tsx','utf8')
 const bridge=readFileSync('src/components/angel-gift/WebStage.tsx','utf8')
 const surface=readFileSync('renderer/angel/surface.jsx.source','utf8')
 assert.match(screen,/const inlineCdConfirmation=Platform.OS==='android'&&Boolean\(campaign\?\.cdShelf\)/)
 assert.match(screen,/if\(inline\)return <View accessibilityViewIsModal/)
 assert.match(screen,/BackHandler\.addEventListener\('hardwareBackPress',\(\)=>\{onRequestClose\(\);return true\}\)/)
 assert.match(host,/entry&&committed&&geometry&&viewport\?<View/)
 assert.match(host,/left:fullVisible\?0:geometry.root.width\+1/)
 assert.match(host,/first=requestAnimationFrame\(\(\)=>\{second=requestAnimationFrame\(\(\)=>setFullCovered\(true\)\)\}\)/)
 assert.match(host,/idleCovered=fullVisible&&fullCovered/)
 assert.match(host,/opacity:presentation.idleCovered\?0:1/)
 const payload=bridge.slice(bridge.indexOf('const contentPayload'),bridge.indexOf('const controlPayload'))
 assert.doesNotMatch(payload,/\bwaiting\b/)
 assert.match(bridge,/controlPayload=JSON.stringify\(\{session,scrolling,waiting,paused:/)
 assert.match(surface,/typeof control.waiting!=='boolean'/)
 assert.match(surface,/waiting:pendingControl.control.waiting===true/)
 assert.match(surface,/currentState=\{\.\.\.currentState,paused,scrolling,waiting\}/)
})
