import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { BADGE_LIGHTING_INTERVAL_MS, hasMeaningfulBadgeTilt, shouldAnimateCollectorFoil, shouldUpdateBadgeLighting, type BadgeTilt } from '../src/lib/angel-gift-material'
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

test('lighting publishes promptly, coalesces intermediate samples and catches up to the final pose', () => {
  const neutral = { x: 0, y: 0 }
  const first = { x: 1, y: -1 }
  const final = { x: 4, y: -2 }
  assert.equal(shouldUpdateBadgeLighting(neutral, first, null, 0), true)
  assert.equal(shouldUpdateBadgeLighting(first, final, 0, BADGE_LIGHTING_INTERVAL_MS - 1), false)
  assert.equal(shouldUpdateBadgeLighting(first, final, 0, BADGE_LIGHTING_INTERVAL_MS), true)
  assert.equal(shouldUpdateBadgeLighting(first, first, 0, 100), false)
  assert.equal(shouldUpdateBadgeLighting(first, final, 100, 1), true)
  assert.equal(shouldUpdateBadgeLighting(first, final, 0, Number.NaN), false)

  let light: BadgeTilt = neutral
  let lastAt: number | null = null
  let updates = 0
  for (let i = 1; i <= 60; i += 1) {
    const latest = { x: i / 15, y: -i / 30 }
    const now = i * 16
    if (shouldUpdateBadgeLighting(light, latest, lastAt, now)) { light = latest; lastAt = now; updates += 1 }
  }
  if (shouldUpdateBadgeLighting(light, final, lastAt, 1100)) light = final
  assert.ok(updates > 0 && updates <= 30)
  assert.deepEqual(light, final)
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

test('sensor callback does not synchronously read shared values back on the JS thread', () => {
  const source = readFileSync('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')
  const callback = source.slice(source.indexOf('subscription = DeviceMotion.addListener'), source.indexOf('appStateSubscription = AppState.addEventListener'))
  assert.ok(callback.includes('rotateX.value = tilt.x') && callback.includes('rotateY.value = tilt.y'))
  assert.doesNotMatch(callback, /=\s*(?:sensorX|sensorY|rotateX|rotateY|lightX|lightY)\.value/)
  assert.ok(callback.includes('shouldUpdateBadgeLighting(lastLight, tilt, lastLightAt, now)'))
})
