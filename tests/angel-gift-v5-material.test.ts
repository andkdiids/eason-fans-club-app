import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const room = readFileSync('src/components/angel-gift/DiscRoom.tsx', 'utf8')
const material = readFileSync('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')

test('CD material final polish keeps native animation source and adds an alpha-only foil overlay', () => {
  assert.match(room, /function SpinePrint[\s\S]*?disc\.spine \|\| disc\.album \|\| disc\.title/)
  assert.match(room, /<ShelfDepth\s*\/>/)
  assert.match(room, /<Medal disc=\{disc\} size=\{size \* 1\.2\} active=\{badge && complete && !reduced\}/)
  assert.match(room, /usePublicBadgeMotion\(disc.badgeId, active && disc.motion === true && !disc.hidden && !direct\)/)
  assert.match(room, /source=\{\{ uri \}\}/)
  assert.match(room, /!ready \? <Art uri=\{disc.image\}/)
  assert.match(room, /\{artwork\}[\s\S]*?<BadgeFoilOverlay/)
  const overlay = material.slice(material.indexOf('export function BadgeFoilOverlay'), material.indexOf('export function BadgeArtwork'))
  assert.match(overlay, /<Specular/)
  assert.doesNotMatch(overlay, /<SkiaImage|<Image\b/, 'overlay must not repaint the original animated image')
  assert.match(material, /<Mask mode="alpha"/)
})

test('CD waveform reflects actual sampled audio and stays to the left of the existing volume control', () => {
  assert.match(room, /player\.addListener\('audioSampleUpdate'/)
  assert.match(room, /bars\.set\(spectrum\(frames\)\)/)
  assert.match(room, /visible && silence\.map/)
  assert.match(room, /scaleY: withTiming\(v/)
  assert.match(room, /accessibilityLabel=\{sampling && playing && !paused/)
  assert.ok(room.indexOf('<WaveBar key=') < room.indexOf('accessibilityLabel="试听音量"'))
  assert.match(room, /onResponderMove=\{\(e\) => setVolume/)
  assert.match(room, /accessibilityLabel="试听音量"/)
  assert.match(room, /<Transport[\s\S]*?bars=\{bars\}[\s\S]*?onSampling=\{setSampling\}/)
})
