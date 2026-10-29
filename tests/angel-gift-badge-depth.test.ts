import assert from 'node:assert/strict'
import test from 'node:test'
import { badgeMaterialTracking } from '../src/lib/angel-gift-material'

test('the badge metal highlight stays centered at the neutral card pose', () => {
  assert.deepEqual(badgeMaterialTracking(0, 0), {
    specularX: 0.5,
    specularY: 0.5,
    foilGradientX: 0.5,
    foilGradientY: 0.45,
    pearlescentShift: 0,
    badgeGlint: 0,
  })
})

test('shared card tilt moves the badge-local specular and foil light positions', () => {
  const neutral = badgeMaterialTracking(0, 0)
  const tilted = badgeMaterialTracking(12, -9)
  assert.notEqual(tilted.specularX, neutral.specularX)
  assert.notEqual(tilted.specularY, neutral.specularY)
  assert.notEqual(tilted.foilGradientX, neutral.foilGradientX)
  assert.notEqual(tilted.foilGradientY, neutral.foilGradientY)
  assert.notEqual(tilted.pearlescentShift, neutral.pearlescentShift)
  assert.notEqual(tilted.badgeGlint, neutral.badgeGlint)
})

test('extreme and non-finite tilt remains bounded for stable material lighting', () => {
  const bounded = badgeMaterialTracking(1000, Number.POSITIVE_INFINITY)
  assert.ok(bounded.specularX >= -0.2 && bounded.specularX <= 1.2)
  assert.ok(bounded.specularY >= -0.2 && bounded.specularY <= 1.2)
  assert.ok(bounded.foilGradientX >= -0.2 && bounded.foilGradientX <= 1.2)
  assert.ok(bounded.foilGradientY >= -0.2 && bounded.foilGradientY <= 1.2)
  assert.ok(Number.isFinite(bounded.pearlescentShift))
  assert.ok(Number.isFinite(bounded.badgeGlint))
})
