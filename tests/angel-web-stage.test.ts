import { stageOrigin, trustedStageMessage } from '../src/lib/angel-stage-origin'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stageHTML } from '../renderer/angel/stage.generated'
import { parseShelf } from '../src/lib/angel-cd'

const room = readFileSync('src/components/angel-gift/DiscRoom.tsx', 'utf8')
const bridge = readFileSync('src/components/angel-gift/WebStage.tsx', 'utf8')
const host = readFileSync('src/components/angel-gift/WebStageHost.tsx', 'utf8')
test('idle rack stays in scroll content through cold draw handoff without two active stages', () => {
  assert.equal(room.match(/<WebStageAnchor\b/g)?.length, 1)
  assert.equal(host.match(/<WebStageRenderer\b/g)?.length, 2)
  assert.match(host, /entry&&committed&&geometry&&viewport\?<View/)
  assert.match(host, /slot&&size\?<View/)
  assert.match(host, /opacity:presentation.idleCovered\?0:1/)
  assert.match(host, /draws=\{null\} waiting=\{full\|\|presentation.full\} paused=\{presentation.idleCovered\|\|\(!full&&!presentation.full&&props.paused\)\}/)
  assert.match(host, /initialCursor=\{presentation.cursor.scope===props.scopeKey\?presentation.cursor.index:0\}/)
  assert.match(host, /key=\{entry.props.scopeKey\}/)
  assert.doesNotMatch(room, /DrawRack/)
  assert.match(room, /draws=\{draws\}/)
  assert.match(room, /discInDeck\(item, deck.loaded\)/)
})
test('the bundled document is offline code with a media-only CSP, no draw or playback API', () => {
  assert.ok(stageHTML.includes("default-src 'none'"))
  assert.ok(stageHTML.includes('img-src https://media.ecfc.fans https://ecfc.fans'))
  assert.doesNotMatch(stageHTML, /<script[^>]*\bsrc=|\/api\/angel-gift|\/api\/auth|RECORD_AUDIO/i)
  assert.doesNotMatch(bridge, /getAccessToken|\.post\(|requestPermissions|angelGiftApi/)
  assert.match(bridge, /event.session\s*===\s*session/)
})
test('all original reveal phases and the dual bleed/print CSS ship in the renderer', () => {
  for (const phase of [
    'ACCELERATING',
    'SELECTING',
    'EXTRACTING',
    'CHARGING',
    'RARITY_REVEAL',
    'OPENING',
    'DISC_SPINNING',
    'GALAXY_FORMING',
    'REWARD_EJECTING',
    'RESULT',
  ]) {
    assert.ok(stageHTML.includes(phase), phase)
  }
  assert.ok(stageHTML.includes('.printBleed {transform:scale(1.72);filter:blur(8px);opacity:.72;}'))
  assert.ok(stageHTML.includes('.printedBadge {transform:scale(1.28);opacity:.84;}'))
})
test('theme and per-disc rarity survive the mobile API mapping without adding prizes', () => {
  const theme = { goldHoldMs: 710, spin: 1.3, tiers: { purple: { intensity: 0.87 } } }
  const shelf = parseShelf({
    cdShelf: { theme, prizes: [{ id: 'p', title: 'CD', type: 'BADGE', sleeve: { rarity: 'purple' } }] },
  })
  assert.deepEqual(shelf?.theme, theme)
  assert.deepEqual(
    shelf?.prizes.map((p) => [p.id, p.rarity]),
    [['p', 'purple']],
  )
})

test('accept Android WebMessageListener origin and exact local document only', () => {
  for (const url of [stageOrigin, stageOrigin + '/']) assert.ok(trustedStageMessage(url))
  for (const url of ['about:blank', 'null', stageOrigin + '.example', stageOrigin + '/fake', 'http://angel-render.invalid'])
    assert.equal(trustedStageMessage(url), false)
})

test('shelf lengths resolve against the phone viewport, not inset WebView width', () => {
  assert.ok(stageHTML.includes('calc(45.5 * var(--phone-vw, 1vw))'))
  assert.ok(bridge.includes('viewHeight,phoneWidth}=viewport')); assert.ok(bridge.includes('phoneWidth / 100'))
})

test('reviewed foil stencils are byte-identical local PNGs, never relative network requests', () => {
  for (const name of ['shun', 'aspirin', 'best-friend', 'credit-card']) {
    const data = readFileSync('renderer/angel/badge-foil/' + name + '-mask.png')
    assert.ok(stageHTML.includes('data:image/png;base64,' + data.toString('base64')))
  }
  assert.ok(!stageHTML.includes('/badge-foil/'))
  assert.ok(stageHTML.includes('transparent 0 39%,#000 42%,#000 96%,transparent'))
})

test('draw optics uses one full-viewport canvas outside the clipped rack and 3D jewel', () => {
  const texture=readFileSync('renderer/angel/draw-disc-optics.webp')
  assert.ok(stageHTML.includes('data:image/webp;base64,'+texture.toString('base64')))
  const plane=stageHTML.match(/\.drawDiscPlane\s*\{[^}]+\}/)?.[0]??''
  assert.match(plane,/inset:0;width:100%;height:100%/)
  assert.doesNotMatch(plane,/transform|mask|contain/)
  const painter=readFileSync('renderer/angel/draw-optics.ts.source','utf8')
  assert.match(painter,/ctx\.rotate\(spin/)
  assert.match(painter,/ctx\.drawImage\(drawOpticalTexture/)
  assert.match(painter,/ctx\.clearRect\(0,0,width,height\)/)
  const builder=readFileSync('renderer/angel/build.cjs','utf8')
  assert.match(builder,/<canvas className=\{css.drawDiscPlane\} ref=\{drawOpticsCanvas\}/)
  assert.match(builder,/<div className=\{css.rackPaint\}><div className=\{css.chamber\}/)
  assert.match(stageHTML,/\.stage \{position:absolute;margin:0;inset:0;width:100%;height:100%;[^}]*contain:none;/)
  assert.match(stageHTML,/\.rackPaint \{[^}]*overflow:hidden;/)
})

test('native stage keeps its size, follows native scroll without delayed HTML translation, and freezes full draw',()=>{
  const layout=readFileSync('src/lib/angel-stage-layout.ts','utf8')
  const screen=readFileSync('src/components/AngelGiftScreen.tsx','utf8')
  assert.ok(layout.includes('x: rack.x - outer.x, y: rack.y - outer.y'))
  assert.ok(layout.includes('full ? fullRack : { ...rack, x: 0, y: 0 }'))
  assert.ok(host.includes('rackUiTranslation(g.measuredOffset,offset,false)'))
  assert.ok(!host.includes('setGeometry(old=>old?{...old,...moveRackWithScroll(old,delta)}:old)'))
  assert.ok(host.includes('viewWidth:size.width,viewHeight:size.height,phoneWidth:width'))
  assert.ok(!host.includes('transform:[{translateY:'))
  assert.ok(host.includes('frozen:isFull?rackPlacement(moveRackWithScroll(old,scrollOffset.current-old.measuredOffset),true).fullRack:undefined'))
  assert.ok(screen.includes('scrollEventThrottle={campaign?.cdShelf?32:16}'))
  assert.ok(screen.includes('stageHost.current?.scroll(offset)'))
  assert.ok(!screen.includes('scheduleOnRN(observeScroll'))
  // Only a real manual rack pan may reposition the list, never submitDraw.
  const manual=screen.slice(screen.indexOf('const onRackDrag='),screen.indexOf('const onScroll ='))
  const submit=screen.slice(screen.indexOf('const submitDraw ='),screen.indexOf('const requestDraw'))
  assert.ok(manual.includes('stageList.current?.scrollToOffset({offset,animated:false})'))
  assert.ok(manual.includes('if(drawLock.current||switchLock.current||drawConfirmationLock.current'))
  assert.ok(!submit.includes('scrollToOffset'))
  assert.equal(screen.match(/stageList\.current\?\.scrollToOffset/g)?.length,1)
  assert.ok(host.includes('pendingRackPan.current={start:pan.start,translation:event.translation}'))
  assert.ok(host.includes('onRackDrag(pending.start,pending.translation)'))
  assert.ok(host.includes('rackPanFrame.current=requestAnimationFrame'))
  assert.ok(bridge.includes('parseRackPanEvent(event)'))
  assert.ok(bridge.includes('!full&&!waiting&&!paused&&rackVisible&&active&&focused'))
  const touch=readFileSync('renderer/angel/surface.jsx.source','utf8')
  assert.ok(touch.includes('dy=event.screenY-state.y'))
  assert.ok(touch.includes("state.axis=Math.abs(dx)>Math.abs(dy)*1.17?'x':'y'"))
  assert.ok(touch.includes("if(state.axis!=='y')return"))
  assert.ok(touch.includes("window.addEventListener('pointercancel',endRackPan"))
  assert.ok(touch.includes("window.addEventListener('pointerup',event=>{updateRackPan(event);endRackPan(event)}"))
  assert.ok(bridge.includes('opacity:painted?1:0'))
  assert.match(host, /slot&&size\?<View/)
  assert.match(bridge, /event.type===.cursor./)
})

test('committed CD animation opens the final receipt directly for one, five and ten draws', () => {
  const source = readFileSync('renderer/angel/AngelGiftCdStage.tsx.source', 'utf8')
  assert.match(source, /if \(resultReady && !t\.completed\) \{\s*t\.completed = true[\s\S]{0,150}complete\.current\(\)/)
  assert.doesNotMatch(source, /setBatch\(true\)|<BatchReveal draw=/)
  assert.doesNotMatch(stageHTML, /依次揭晓|全部揭晓|查看执药结果/)
  const surface = readFileSync('renderer/angel/surface.jsx.source', 'utf8')
  assert.match(surface, /onComplete=\{promote\}/)
  assert.match(surface, /showing&&cdDraw&&receipt\?createPortal\(<ResultModal/)
})
test('committed receipt shares the final stage instead of resetting to idle mid-transition', () => {
  const surface=readFileSync('renderer/angel/surface.jsx.source','utf8')
  const receipt=readFileSync('renderer/angel/receipt.tsx.source','utf8')
  const css=readFileSync('renderer/angel/viewport.css.source','utf8')
  assert.match(surface,/draw=\{props.waiting\?null:results\} paused=\{props.paused\|\|showing\}/)
  assert.doesNotMatch(surface,/draw=\{showing\|\|props.waiting/)
  assert.match(receipt,/data-reduced=\{reduced \|\| undefined\}/)
  assert.match(css,/receiptArrival \.36s/)
  assert.match(css,/@keyframes receiptArrival \{from\{opacity:0\}to\{opacity:1\}\}/)
  assert.match(css,/prefers-reduced-motion:reduce/)
  assert.ok(stageHTML.includes('receiptArrival'))
})
