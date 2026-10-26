import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { angelGiftRevealHeading, isAngelGiftDrawLocked, isAngelGiftRevealActive, transitionAngelGiftReveal, type AngelGiftRevealPhase } from '../src/lib/angel-gift-reveal'

test('Angel Gift reveal follows the full-screen request, meteor, impact, badge, and action sequence', () => {
  const transitions: [AngelGiftRevealPhase, Parameters<typeof transitionAngelGiftReveal>[1], AngelGiftRevealPhase][] = [
    ['IDLE', 'START', 'DRAW_REQUEST'],
    ['DRAW_REQUEST', 'REQUEST_STARTED', 'GALAXY_CHARGE'],
    ['GALAXY_CHARGE', 'READY', 'METEOR_APPROACH'],
    ['METEOR_APPROACH', 'IMPACT', 'IMPACT_FLASH'],
    ['IMPACT_FLASH', 'FLASH_COMPLETE', 'BADGE_REVEAL'],
    ['BADGE_REVEAL', 'BADGE_REVEALED', 'BADGE_FLOAT'],
    ['BADGE_FLOAT', 'FLOAT_COMPLETE', 'RESULT_ACTIONS'],
    ['RESULT_ACTIONS', 'RESET', 'IDLE'],
  ]
  for (const [from, event, expected] of transitions) assert.equal(transitionAngelGiftReveal(from, event), expected)
  for (const phase of ['DRAW_REQUEST', 'GALAXY_CHARGE', 'METEOR_APPROACH', 'IMPACT_FLASH', 'BADGE_REVEAL', 'BADGE_FLOAT', 'RESULT_ACTIONS'] as const) {
    assert.equal(isAngelGiftDrawLocked(phase), true)
    assert.equal(isAngelGiftRevealActive(phase), true)
  }
  for (const phase of ['IDLE', 'ERROR'] as const) {
    assert.equal(isAngelGiftDrawLocked(phase), false)
    assert.equal(isAngelGiftRevealActive(phase), false)
  }
  assert.equal(transitionAngelGiftReveal('METEOR_APPROACH', 'FAILED'), 'ERROR')
  assert.equal(transitionAngelGiftReveal('ERROR', 'RESET'), 'IDLE')
  assert.equal(transitionAngelGiftReveal('ERROR', 'START'), 'DRAW_REQUEST')
})

test('new and duplicate reveal labels use only server result flags', () => {
  assert.equal(angelGiftRevealHeading(true, false), '获得新勋章')
  assert.equal(angelGiftRevealHeading(false, true), '重复收藏')
  assert.equal(angelGiftRevealHeading(false, false), '本次结果')
})

test('meteor waits for server data, image readiness, and minimum charge', () => {
  const source = readFileSync('src/components/AngelGiftScreen.tsx', 'utf8')
  const reveal = readFileSync('src/components/angel-gift/AngelGiftReveal.tsx', 'utf8')
  assert.match(source, /phaseRef\.current === 'GALAXY_CHARGE' && state\.result && state\.image && state\.charge/)
  assert.match(source, /readiness\.current\.result = true/)
  assert.match(source, /readiness\.current\.image = true/)
  assert.match(source, /readiness\.current\.charge = true/)
  assert.match(reveal, /scheduleOnRN\(onMinimumChargeElapsed\)/)
  assert.match(reveal, /'METEOR_APPROACH'/)
  assert.match(reveal, /'IMPACT_FLASH'/)
})

test('result uses a full-screen dark reveal and does not expand an inline card', () => {
  const reveal = readFileSync('src/components/angel-gift/AngelGiftReveal.tsx', 'utf8')
  const screen = readFileSync('src/components/AngelGiftScreen.tsx', 'utf8')
  assert.match(reveal, /<Modal visible=\{visible\}/)
  assert.match(reveal, /statusBarTranslucent/)
  assert.match(reveal, /<Line p1=\{meteorTail\} p2=\{meteorHead\}/)
  assert.match(reveal, /<BadgeArtwork/)
  assert.doesNotMatch(reveal, /panelProgress|CARD_EXPANDED|CARD_EXPANDED|<Image\b/u)
  assert.match(reveal, /收下/)
  assert.doesNotMatch(reveal, /panelProgress|CARD_EXPANDED/)
  assert.match(screen, /drawResult && revealPhase === 'IDLE'/)
  assert.match(screen, /draw=\{drawResult\}/)
  assert.match(screen, /drawLock\.current = false/)
})

test('badge material removes the circular halo and keeps glint alpha-masked to the badge image', () => {
  const material = readFileSync('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')
  const surface = readFileSync('src/components/angel-gift/CollectorCardSurface.tsx', 'utf8')
  assert.match(material, /<Mask mode="alpha" mask=\{<SkiaImage/)
  assert.match(material, /onReady\?\.\(\)/)
  assert.match(material, /useImage\(imageUrl, onLoadError\)/)
  assert.doesNotMatch(material, /viewerShadow|shadowParallax/)
  assert.doesNotMatch(surface, /<Circle|RadialGradient/)
  assert.match(surface, /<RoundedRect/)
})
