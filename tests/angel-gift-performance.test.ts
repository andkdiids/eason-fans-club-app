import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { combineBadgeTilt, hasMeaningfulBadgeTilt, resolveBadgeDragTilt, shouldAnimateCollectorFoil, type BadgeTilt } from '../src/lib/angel-gift-material'
import { shouldMountAngelGiftReveal, transitionAngelGiftReveal, type AngelGiftRevealPhase } from '../src/lib/angel-gift-reveal'

test('sensor noise is skipped while accumulated real motion is delivered', () => {
  const neutral = { x: 0, y: 0 }
  assert.equal(hasMeaningfulBadgeTilt(neutral, { x: 0.08, y: -0.08 }), false)
  assert.equal(hasMeaningfulBadgeTilt(neutral, { x: 0.13, y: 0 }), true)
  assert.equal(hasMeaningfulBadgeTilt(neutral, { x: Number.NaN, y: 1 }), false)
  assert.equal(hasMeaningfulBadgeTilt({ x: Number.NaN, y: 0 }, { x: 1, y: 0 }), true)

  let previous: BadgeTilt = neutral
  let delivered = 0
  for (let step = 1; step <= 100; step += 1) {
    const next = { x: step * 0.02, y: 0 }
    if (hasMeaningfulBadgeTilt(previous, next)) { previous = next; delivered += 1 }
  }
  assert.ok(delivered > 0 && delivered < 25)
  assert.ok(2 - previous.x < 0.12)
})

test('drag and sensor share a continuously bounded front-facing pose', () => {
  const neutral = { x: 0, y: 0 }
  assert.deepEqual(resolveBadgeDragTilt(neutral, 0, 0, 300), neutral)
  const drag = resolveBadgeDragTilt(neutral, 60, -60, 300)
  assert.ok(drag.x > 0 && drag.y > 0)
  assert.deepEqual(combineBadgeTilt({ x: 4, y: -3 }, drag), { x: 11, y: 3 })
  assert.deepEqual(combineBadgeTilt({ x: 18, y: -14 }, { x: 10, y: -10 }), { x: 20, y: -15 })
  assert.deepEqual(combineBadgeTilt({ x: Number.NaN, y: 1 }, { x: 2, y: Number.NaN }), { x: 2, y: 1 })
  assert.deepEqual(resolveBadgeDragTilt(neutral, 10000, -10000, 300), { x: 20, y: 15 })
  // Starting a second drag during the release starts from the current touch offset.
  assert.deepEqual(resolveBadgeDragTilt(drag, 0, 0, 300), drag)
  for (let step = 0; step <= 20; step += 1) {
    const fraction = 1 - step / 20
    const pose = combineBadgeTilt({ x: 5, y: -2 }, { x: drag.x * fraction, y: drag.y * fraction })
    assert.ok(pose.x >= -20 && pose.x <= 20 && pose.y >= -15 && pose.y <= 15)
    if (step === 20) assert.deepEqual(pose, { x: 5, y: -2 })
  }
})

test('foil animation is limited to visible owned cards while viewer tilt remains available', () => {
  assert.equal(shouldAnimateCollectorFoil(false, true, false, 'compact'), false)
  assert.equal(shouldAnimateCollectorFoil(true, false, false, 'compact'), false)
  assert.equal(shouldAnimateCollectorFoil(true, true, true, 'compact'), false)
  assert.equal(shouldAnimateCollectorFoil(true, true, false, 'compact'), true)
  assert.equal(shouldAnimateCollectorFoil(true, true, true, 'viewer'), true)
})

test('reveal mounts only when needed without hiding an error or a server result', () => {
  const phases: AngelGiftRevealPhase[] = ['REQUESTING', 'GALAXY_CHARGE', 'LIGHT_ACCELERATION', 'BADGE_POPUP', 'RESULT_IDLE', 'ERROR']
  assert.equal(shouldMountAngelGiftReveal('IDLE'), false)
  for (const phase of phases) assert.equal(shouldMountAngelGiftReveal(phase), true, phase)
  assert.equal(shouldMountAngelGiftReveal(transitionAngelGiftReveal('IDLE', 'START')), true)
  assert.equal(shouldMountAngelGiftReveal(transitionAngelGiftReveal('RESULT_IDLE', 'RESET')), false)
  assert.equal(shouldMountAngelGiftReveal(transitionAngelGiftReveal('ERROR', 'RESET')), false)
})

test('sensor, drag, card and light use the same UI-thread pose without a fixed frame throttle', () => {
  const source = readFileSync('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')
  const clock = readFileSync('src/components/angel-gift/useAngelGiftMotion.ts', 'utf8')
  const screen = readFileSync('src/components/AngelGiftScreen.tsx', 'utf8')
  assert.match(source, /useAnimatedSensor\(SensorType\.ROTATION, \{ interval: 'auto'/)
  assert.match(source, /useAnimatedReaction\(/)
  assert.match(source, /sensorX\.set\(tilt\.x\)/)
  assert.match(source, /sensorY\.set\(tilt\.y\)/)
  assert.match(source, /resolveBadgeDragTilt\(/)
  assert.match(source, /combineBadgeTilt\(/)
  assert.match(source, /tiltX=\{rotateX\} tiltY=\{rotateY\}/)
  assert.match(source, /rotateX=\{rotateX\} rotateY=\{rotateY\}/)
  assert.match(source, /GestureDetector gesture=\{gestures\}/)
  assert.match(source, /height: width \* 1\.5/)
  assert.match(source, /onFinalize\(\(\) => \{/)
  assert.doesNotMatch(source + clock, /DeviceMotion\.setUpdateInterval|BADGE_LIGHTING_INTERVAL_MS|shouldUpdateBadgeLighting|setInterval|requestAnimationFrame/)
  assert.match(clock, /useFrameCallback/)
  assert.match(clock, /frames\.setActive\(\(active \|\| overlayActive\) && !reduced\)/)
  assert.match(clock, /if \(!active\) return/)
  assert.match(screen, /const revealVisible = shouldMountAngelGiftReveal\(revealPhase\)/)
  assert.match(screen, /const animationVisible = Boolean\(selectedBadge\) \|\| revealing/)
  assert.match(screen, /overlayVisible \|\| \(!poolVisible && visibleIds\.size === 0\) \|\| cdDrawBusy, animationVisible/)
  assert.match(screen, /active=\{motion\.active && visibleIds\.has\(item\.id\)\}/)
  assert.match(screen, /\{revealVisible \? <AngelGiftReveal/)
})
