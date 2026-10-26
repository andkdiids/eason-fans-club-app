import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { angelGiftRevealHeading, isAngelGiftDrawLocked, transitionAngelGiftReveal, type AngelGiftRevealPhase } from '../src/lib/angel-gift-reveal'

test('Angel Gift reveal follows the server-result state machine and holds draw lock until dismissed', () => {
  const transitions: [AngelGiftRevealPhase, Parameters<typeof transitionAngelGiftReveal>[1], AngelGiftRevealPhase][] = [
    ['IDLE', 'START', 'REQUESTING'],
    ['REQUESTING', 'POOL_STARTED', 'POOL_ACTIVE'],
    ['POOL_ACTIVE', 'RESULT_RECEIVED', 'RESULT_READY'],
    ['RESULT_READY', 'REVEAL_STARTED', 'REVEALING'],
    ['REVEALING', 'REVEAL_FINISHED', 'REVEALED'],
    ['REVEALED', 'DISMISS', 'DISMISSED'],
  ]
  for (const [from, event, expected] of transitions) assert.equal(transitionAngelGiftReveal(from, event), expected)
  for (const phase of ['REQUESTING', 'POOL_ACTIVE', 'RESULT_READY', 'REVEALING', 'REVEALED'] as const) assert.equal(isAngelGiftDrawLocked(phase), true)
  assert.equal(isAngelGiftDrawLocked('IDLE'), false)
  assert.equal(isAngelGiftDrawLocked('DISMISSED'), false)
  assert.equal(transitionAngelGiftReveal('REQUESTING', 'FAILED'), 'ERROR')
  assert.equal(transitionAngelGiftReveal('ERROR', 'RESET'), 'IDLE')
})

test('new and duplicate reveal labels use only the server result flags', () => {
  assert.equal(angelGiftRevealHeading(true, false), '获得新勋章')
  assert.equal(angelGiftRevealHeading(false, true), '重复收藏')
  assert.equal(angelGiftRevealHeading(false, false), '本次结果')
})
test('screen reveal starts at the pool result and withholds the lower summary until accepted', () => {
  const source = readFileSync('src/components/AngelGiftScreen.tsx', 'utf8')
  const pool = readFileSync('src/components/angel-gift/GalaxyPool.tsx', 'utf8')
  assert.match(source, /revealDraw=\{drawResult\}/)
  assert.match(pool, /poolBadgeReveal/)
  assert.match(pool, /withTiming\(0\.4/)
  assert.match(pool, /rotateY/)
  assert.match(source, /revealPhase === 'REVEALED'/)
  assert.match(source, /收下/)
  assert.match(source, /drawResult && revealPhase === 'DISMISSED'/)
  assert.match(source, /isAngelGiftDrawLocked\(revealPhase\)/)
  assert.match(source, /setRevealPhase\(\(current\) => transitionAngelGiftReveal\(current, 'FAILED'\)\)/)
})
