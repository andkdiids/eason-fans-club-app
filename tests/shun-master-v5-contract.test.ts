import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const api = readFileSync(new URL('../src/api/shun-master.ts', import.meta.url), 'utf8')
const animation = readFileSync(new URL('../src/components/shun-master/ShunLetterSendAnimation.tsx', import.meta.url), 'utf8')
const screen = readFileSync(new URL('../app/shun-master.tsx', import.meta.url), 'utf8')
const route = readFileSync(new URL('../src/lib/notification-route.ts', import.meta.url), 'utf8')

test('the native client speaks the V5 routes and never invents a local settlement', () => {
  for (const marker of [
    "'/round/'", "'/letter'", "'/captured'", "'/capture-letter'",
    "'/letter/'", "'/capture-letter/'", "'/opt-out'",
  ]) assert.ok(api.includes(marker), marker)
  assert.match(api, /bonusAwarded: number/)
  assert.match(api, /optedOut: boolean/)
  assert.match(api, /hasLetter\?: boolean/)
  assert.match(api, /hasCaptureLetter\?: boolean/)
  assert.match(api, /SHUN_LETTER_MAX_LENGTH = 60/)
  // No amount, probability or answer is ever computed on the device.
  assert.ok(!/Math\.random|probability|weightedIndex|pickStratified/.test(api))
})

test('one 1500ms clock drives the shared letter animation with an always-usable skip button', () => {
  assert.match(animation, /SHUN_LETTER_ANIMATION_MS = 1500/)
  const timings = animation.match(/progress\.value = withTiming\(/g) || []
  assert.equal(timings.length, 1, 'exactly one clock for every beat')
  assert.match(animation, /duration: reducedMotion \? 0 : CLOCK/)
  assert.match(animation, /reduceMotion: ReduceMotion\.System/)
  assert.match(animation, /跳过动画/)
  assert.match(animation, /top: insets\.top \+ 8/)
  assert.match(animation, /minHeight: 48/)
  // Every beat shares the same progress value, never a stacked timer per stage.
  assert.ok(!/setTimeout\([^)]*beat\(/.test(animation))
  for (const beat of ['beat(120)', 'beat(380)', 'beat(700)', 'beat(900)', 'beat(1120)', 'beat(1500)']) {
    assert.ok(animation.includes(beat), beat)
  }
})

test('the screen reuses the badge system instead of hardcoding thresholds', () => {
  assert.ok(!screen.includes('727'), 'thresholds stay server-driven')
  assert.ok(screen.includes("router.push('/badges')"))
  assert.ok(!/WebView/.test(screen), 'native page, not a web wrapper')
  assert.match(screen, /SHUN_LETTER_MAX_LENGTH/)
  assert.match(screen, /letterParam/)
  assert.match(screen, /永久退出顺大师/)
  assert.match(screen, /意外惊喜/)
  assert.match(screen, /shunMasterApi\.notify\(/)
  assert.match(screen, /shunMasterApi\.captureNotify\(/)
  assert.match(screen, /shunMasterApi\.optOut\(/)
})

test('letter notifications keep the round target and add only the letter marker', () => {
  assert.match(route, /letter\?: '1'; captureLetter\?: '1'|captureLetter\?: '1'/)
  assert.match(route, /searchParams\.get\('letter'\)/)
  assert.match(route, /captureLetter \? \{ captureLetter \} : \{\}/)
})
