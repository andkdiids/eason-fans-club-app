import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveBadgeDepthPose } from '../src/lib/angel-gift-material'

test('resting medal has no added parallax and keeps a subtle projection shadow', () => {
  assert.deepEqual(resolveBadgeDepthPose(0, 0), {
    parallaxX: 0,
    parallaxY: 0,
    shadowX: 0,
    shadowY: 0,
    shadowOpacity: 0.12,
  })
})

test('bounded card tilt creates small opposite badge parallax and an independently offset soft shadow', () => {
  const pose = resolveBadgeDepthPose(20, 15)
  assert.equal(pose.parallaxX, -6)
  assert.equal(pose.parallaxY, 6)
  assert.equal(pose.shadowX, 2.1)
  assert.ok(Math.abs(pose.shadowY + 1.8) < 1e-9)
  assert.ok(pose.shadowOpacity >= 0.12 && pose.shadowOpacity <= 0.18)
  assert.ok(Math.abs(pose.parallaxX) <= 6 && Math.abs(pose.parallaxY) <= 6)
})

test('non-finite tilt falls back to a centered stable pose', () => {
  assert.deepEqual(resolveBadgeDepthPose(Number.NaN, Number.POSITIVE_INFINITY), resolveBadgeDepthPose(0, 0))
})

test('reduced motion removes dynamic parallax while retaining a light static shadow', () => {
  const pose = resolveBadgeDepthPose(20, -15, true)
  assert.equal(pose.parallaxX, 0)
  assert.equal(pose.parallaxY, 0)
  assert.equal(pose.shadowX, 0)
  assert.equal(pose.shadowY, 0)
  assert.equal(pose.shadowOpacity, 0.12)
})

test('the depth pose exposes only translations and shadow appearance, never an independent rotation', () => {
  assert.deepEqual(Object.keys(resolveBadgeDepthPose(12, -9)).sort(), [
    'parallaxX', 'parallaxY', 'shadowOpacity', 'shadowX', 'shadowY',
  ])
})
