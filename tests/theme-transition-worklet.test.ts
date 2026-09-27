import assert from 'node:assert/strict'
import test from 'node:test'
import { THEME_REVEAL_FEATHER_DP, themeRevealGradientStops } from '../src/theme/theme-transition'

test('radial mask worklet has no imported/module-scope geometry or color dependencies', () => {
  const source = themeRevealGradientStops.toString()
  assert.match(source, /["']worklet["']/)
  assert.doesNotMatch(source, /THEME_REVEAL_FEATHER_DP/)
  assert.match(source, /feather\s*=\s*26/)
  assert.match(source, /const MASK_WHITE\s*=\s*-1/)
  assert.match(source, /const MASK_TRANSPARENT_WHITE\s*=\s*(?:0x00ffffff|16777215)/)
  assert.equal(THEME_REVEAL_FEATHER_DP, 26)
  assert.deepEqual(themeRevealGradientStops(0), [0, 0x00ffffff, 1, 0x00ffffff])
})
