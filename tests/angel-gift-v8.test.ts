import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createDeckGate } from '../src/lib/angel-transport'
import { parseShelf } from '../src/lib/angel-cd'

test('50 cycles of competing manual eject, finish, late authorization and account teardown', () => {
  const gate = createDeckGate()
  for (let i = 0; i < 50; i++) {
    const ticket = gate.begin()!
    assert.equal(gate.current(ticket), true)
    if (i % 2) assert.equal(gate.accept(ticket), true)
    assert.equal(gate.begin(), undefined)
    assert.equal(gate.eject(), true)
    assert.equal(gate.eject(), false)
    assert.equal(gate.current(ticket), false)
    assert.equal(gate.accept(ticket), false)
    assert.equal(gate.begin(), undefined)
    gate.reset()
    const next = gate.begin()!
    assert.equal(gate.accept(ticket), false)
    assert.equal(gate.accept(next), true)
    assert.equal(gate.accept(next), false)
    gate.reset()
    assert.equal(gate.current(next), false)
    assert.equal(gate.eject(), false)
  }
})

test('CD preview requires no mic or Visualizer, detaches in layout cleanup', () => {
  const room = readFileSync('src/components/angel-gift/DiscRoom.tsx', 'utf8')
  const pcm = readFileSync('scripts/vendor/DeckPcm.kt', 'utf8')
  assert.doesNotMatch(
    room + pcm,
    /RECORD_AUDIO|RecordingPermissions|PermissionsAndroid|AudioRecord|Visualizer|setAudioSamplingEnabled/,
  )
  assert.match(pcm, /TeeAudioProcessor/)
  assert.match(pcm, /consumer === callback/)
  assert.match(room, /useLayoutEffect\([\s\S]*subscription.remove\(\)[\s\S]*setDeckPcmEnabled\?\.\(false\)/)
  assert.ok(
    JSON.parse(readFileSync('package.json', 'utf8')).expo.autolinking.android.buildFromSource.includes(
      'expo-audio',
    ),
  )
})

test('idle interval follows the campaign theme and bounds', () => {
  for (const [idleInterval, expected] of [
    [undefined, 3600],
    [12, 2200],
    [6500, 6500],
    [20000, 15000],
  ]) {
    assert.equal(parseShelf({ cdShelf: { prizes: [], theme: { idleInterval } } })?.idleInterval, expected)
  }
})
