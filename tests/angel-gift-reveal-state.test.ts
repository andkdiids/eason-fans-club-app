import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { angelGiftRevealHeading, isAngelGiftDrawLocked, isAngelGiftRevealActive, transitionAngelGiftReveal, type AngelGiftRevealPhase } from '../src/lib/angel-gift-reveal'

test('Angel Gift state machine preserves one continuous reveal and draw lock', () => {
  const transitions: [AngelGiftRevealPhase, Parameters<typeof transitionAngelGiftReveal>[1], AngelGiftRevealPhase][] = [
    ['IDLE', 'START', 'GALAXY_ACCELERATE'],
    ['GALAXY_ACCELERATE', 'GALAXY_ACCELERATED', 'CORE_CHARGE'],
    ['CORE_CHARGE', 'CAN_REVEAL', 'BADGE_EMERGE'],
    ['BADGE_EMERGE', 'BADGE_EMERGED', 'BADGE_REVEAL'],
    ['BADGE_REVEAL', 'CARD_EXPANDED', 'RESULT'],
    ['RESULT', 'DISMISS', 'DISMISSED'],
  ]
  for (const [from, event, expected] of transitions) assert.equal(transitionAngelGiftReveal(from, event), expected)
  for (const phase of ['GALAXY_ACCELERATE', 'CORE_CHARGE', 'BADGE_EMERGE', 'BADGE_REVEAL', 'RESULT'] as const) {
    assert.equal(isAngelGiftDrawLocked(phase), true)
    assert.equal(isAngelGiftRevealActive(phase), true)
  }
  for (const phase of ['IDLE', 'DISMISSED', 'ERROR'] as const) {
    assert.equal(isAngelGiftDrawLocked(phase), false)
    assert.equal(isAngelGiftRevealActive(phase), false)
  }
  assert.equal(transitionAngelGiftReveal('CORE_CHARGE', 'FAILED'), 'ERROR')
  assert.equal(transitionAngelGiftReveal('ERROR', 'RESET'), 'IDLE')
  assert.equal(transitionAngelGiftReveal('DISMISSED', 'START'), 'GALAXY_ACCELERATE')
})

test('new and duplicate reveal labels use only server result flags', () => {
  assert.equal(angelGiftRevealHeading(true, false), '获得新勋章')
  assert.equal(angelGiftRevealHeading(false, true), '重复收藏')
  assert.equal(angelGiftRevealHeading(false, false), '本次结果')
})

test('result waits for server data, image readiness, and minimum charge before badge emergence', () => {
  const source = readFileSync('src/components/AngelGiftScreen.tsx', 'utf8')
  const pool = readFileSync('src/components/angel-gift/GalaxyPool.tsx', 'utf8')
  assert.match(source, /phaseRef\.current === 'CORE_CHARGE' && state\.result && state\.image && state\.charge/)
  assert.match(source, /readiness\.current\.result = true/)
  assert.match(source, /readiness\.current\.image = true/)
  assert.match(source, /readiness\.current\.charge = true/)
  assert.match(pool, /onMinimumChargeElapsed/)
  assert.match(pool, /duration: reduced \? 180 : 1120/)
  assert.match(pool, /duration: reduced \? 180 : 820/)
  assert.match(pool, /duration: reduced \? 180 : 620/)
  assert.match(pool, /scheduleOnRN\(onMinimumChargeElapsed\)/)
})

test('same badge artwork remains mounted through its inline result panel without a second result modal', () => {
  const pool = readFileSync('src/components/angel-gift/GalaxyPool.tsx', 'utf8')
  const reveal = readFileSync('src/components/angel-gift/AngelGiftReveal.tsx', 'utf8')
  const screen = readFileSync('src/components/AngelGiftScreen.tsx', 'utf8')
  assert.equal((pool.match(/<BadgeArtwork\b/g) || []).length, 1)
  assert.match(pool, /<AngelGiftReveal draw=\{activeDraw\}/)
  assert.match(pool, /activeDraw \? <Animated\.View/)
  assert.match(reveal, /panelProgress/)
  assert.match(reveal, /<CollectorCardSurface/)
  assert.match(reveal, /收下/)
  assert.doesNotMatch(reveal, /<Modal|scheduleOnRN|setTimeout/)
  assert.doesNotMatch(screen, /setTimeout/)
  assert.match(screen, /drawResult && revealPhase === 'DISMISSED'/)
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
