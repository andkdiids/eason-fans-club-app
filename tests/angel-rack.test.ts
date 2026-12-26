import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSpectrum, rackPose, rackTarget, sampleEnvelope } from '../src/lib/angel-rack'

test('PCM silence, dynamic range, sign independence and transient isolation', () => {
  const samples = (v: number) => sampleEnvelope(Array(1000).fill(v))
  assert.deepEqual(samples(0), Array(20).fill(0))
  assert.deepEqual(samples(-0.4), samples(0.4))
  assert.ok(samples(0.02)[0] < samples(0.3)[0])
  assert.equal(samples(1)[0], 1)
  const impulse = Array(1000).fill(0)
  impulse[755] = -1
  assert.deepEqual(
    sampleEnvelope(impulse)
      .map((x, i) => (x > 0 ? i : -1))
      .filter((i) => i >= 0),
    [15],
  )
})

test('rack keeps passed sleeves left, makes room continuously, reverses symmetrically', () => {
  for (const width of [169, 183, 195]) {
    let last = -Infinity
    for (let step = -400; step <= 400; step++) {
      const pose = rackPose(step / 100, width)
      const reverse = rackPose(-step / 100, width)
      assert.ok(pose.x > last)
      assert.ok(Math.abs(pose.x + reverse.x) < 1e-6)
      assert.equal(pose.scale, reverse.scale)
      assert.ok(Math.abs(pose.yaw + reverse.yaw) < 1e-6)
      assert.ok(pose.layer <= 90)
      last = pose.x
    }
    assert.equal(rackPose(0, width).scale, 1)
    assert.ok(rackPose(-2, width).x < rackPose(-1, width).x)
  }
})

test('snap projects bounded velocity, small drags spring back and boundaries never wrap', () => {
  assert.equal(rackTarget(0.35, 0, 4), 0)
  assert.equal(rackTarget(0.35, -900, 4), 1)
  assert.equal(rackTarget(2.65, 900, 4), 2)
  assert.equal(rackTarget(4, -3000, 4), 4)
  assert.equal(rackTarget(0, 3000, 4), 0)
})

test('spectrum follows actual PCM frequency and returns to silence on the next silent window', () => {
  const compute = createSpectrum()
  const tone = (k: number, gain: number) =>
    compute(Array.from({ length: 512 }, (_, i) => gain * Math.sin((2 * Math.PI * k * i) / 512)))
  const low = tone(2, 0.3),
    high = tone(90, 0.3)
  assert.ok(low[2] > high[2])
  assert.ok(high[16] > low[16])
  assert.ok(tone(2, 0.05)[2] < low[2])
  assert.deepEqual(compute(Array(512).fill(0)), Array(20).fill(0))
})
