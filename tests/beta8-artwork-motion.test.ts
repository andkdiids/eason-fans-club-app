import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MIN_TITLE_QUOTE_GAP, resolvePrescriptionVisual } from '../src/lib/prescription-visual-spec'
import { badgeFoilStyle, filterBadgeMotion, GALAXY_QUALITY, GALAXY_STAR_ARMS, INITIAL_BADGE_MOTION, INITIAL_FRAME_QUALITY, sampleFrameQuality } from '../src/lib/angel-gift-material'

const source = (file: string) => readFileSync(file, 'utf8')
test('procedural artwork varies actual geometry and keeps text, labels and paper safe across 500 results', () => {
  const specs = Array.from({ length: 500 }, (_, index) => resolvePrescriptionVisual({ dateKey: `fixture-${index}`, songTitle: '处方', lyricText: '同一处方正文' }))
  assert.equal(new Set(specs.map((spec) => spec.paperRotation)).size, 500)
  assert.ok(new Set(specs.map((spec) => `${spec.vinyls[0]!.x},${spec.vinyls[0]!.y}`)).size > 490)
  for (const [index, spec] of specs.entries()) {
    assert.deepEqual(spec, resolvePrescriptionVisual({ dateKey: `fixture-${index}`, songTitle: '处方', lyricText: '同一处方正文' }))
    assert.ok(Math.abs(spec.paperRotation) >= 1.4 && Math.abs(spec.paperRotation) <= 4)
    assert.ok(spec.paperScale >= 0.86 && spec.paperScale <= 0.92)
    assert.ok(spec.quotePosition.y - spec.titlePosition.y - spec.titlePosition.height >= MIN_TITLE_QUOTE_GAP - 0.001)
    assert.ok(spec.quotePosition.y + spec.quotePosition.height < spec.decorativeLine.y - 30)
    for (const vinyl of spec.vinyls) {
      assert.ok(vinyl.labelColor && vinyl.labelRadiusRatio >= 0.28)
      assert.ok(vinyl.grooveCount >= 3 && vinyl.grooveCount <= 6)
    }
    // The main label center is outside the rotated paper and inside the canvas.
    const main = spec.vinyls[0]!
    const cx = main.x * 1080 - (spec.paperX + 430 * spec.paperScale)
    const cy = main.y * 1536 - (spec.paperY + 635 * spec.paperScale)
    const a = -spec.paperRotation * Math.PI / 180
    const localX = (cx * Math.cos(a) - cy * Math.sin(a)) / spec.paperScale + 430
    const localY = (cx * Math.sin(a) + cy * Math.cos(a)) / spec.paperScale + 635
    assert.ok(localX < -12 || localX > 872 || localY < -12 || localY > 1282)
    assert.ok(main.x > 0 && main.x < 1 && main.y > 0 && main.y < 1)
  }
})

test('the four QA dates differ in paper, vinyl, decorations and composition, not just palette', () => {
  const dates = ['2026-10-27', '2026-10-26', '2026-10-25', '2026-10-24']
  const specs = dates.map((dateKey) => resolvePrescriptionVisual({ dateKey, songTitle: '同一首歌', lyricText: '相同测试正文' }))
  for (const key of ['paperRotation', 'paperX', 'paperY', 'paperScale', 'vinyls', 'stripes', 'accentBlocks', 'quotePosition'] as const) assert.equal(new Set(specs.map((spec) => JSON.stringify(spec[key]))).size, 4, key)
})

test('motion calibrates a held phone to zero, filters jitter, wraps angles and clamps tilt', () => {
  const neutral = filterBadgeMotion(INITIAL_BADGE_MOTION, 62, -18)
  assert.equal(neutral.x, 0); assert.equal(neutral.y, 0)
  const jitter = filterBadgeMotion(neutral.state, 62.5, -18.5)
  assert.equal(jitter.x, 0); assert.equal(jitter.y, 0)
  let state = neutral.state
  for (let index = 0; index < 100; index += 1) state = filterBadgeMotion(state, 110, 40).state
  const tilted = filterBadgeMotion(state, 110, 40)
  assert.equal(tilted.x, -6); assert.equal(tilted.y, 8)
  assert.ok(filterBadgeMotion(neutral.state, 67, -13).state.filteredX < 5)
  const crossing = filterBadgeMotion(filterBadgeMotion(INITIAL_BADGE_MOTION, 179, 0).state, -179, 0)
  assert.ok(Math.abs(crossing.x) < 1)
  assert.deepEqual(filterBadgeMotion(neutral.state, Number.NaN, 0).state, neutral.state)
  assert.equal(filterBadgeMotion(INITIAL_BADGE_MOTION, 10, 20, 90).state.neutralX, 20)
})

test('frame timing changes visual complexity while smooth 60/120Hz input keeps high quality', () => {
  for (const ms of [8.33, 16.67]) {
    let state = INITIAL_FRAME_QUALITY
    for (let i = 0; i < 300; i++) state = sampleFrameQuality(state, ms)
    assert.equal(state.level, 0)
  }
  let state = INITIAL_FRAME_QUALITY
  for (let i = 0; i < 180; i++) state = sampleFrameQuality(state, 45)
  assert.equal(state.level, 2)
  for (let i = 0; i < 600; i++) state = sampleFrameQuality(state, 16.67)
  assert.equal(state.level, 0)
  assert.ok(GALAXY_QUALITY[0].stars > GALAXY_QUALITY[1].stars && GALAXY_QUALITY[1].stars > GALAXY_QUALITY[2].stars)
  assert.equal(GALAXY_STAR_ARMS.flat().length, 72)
})

test('foil is stable by badge ID, rarity-specific, subdued when unowned and not a solid-blue card', () => {
  const rare = badgeFoilStyle('badge-1', 'RARE', true)
  assert.deepEqual(rare, badgeFoilStyle('badge-1', 'RARE', true))
  assert.notDeepEqual(rare.metal, badgeFoilStyle('badge-1', 'LEGENDARY', true).metal)
  assert.notEqual(rare.highlightX, badgeFoilStyle('badge-2', 'RARE', true).highlightX)
  assert.ok(badgeFoilStyle('badge-1', 'RARE', false).intensity < rare.intensity)
  assert.notEqual(rare.paper, '#152538')
  const delays = Array.from({ length: 12 }, (_, i) => badgeFoilStyle(`badge-${i}`, 'EPIC', true).delay)
  assert.ok(delays.every((delay) => delay >= 5 && delay <= 12))
  assert.ok(new Set(delays).size > 8)
})

test('runtime boundaries keep animations native, visible-only, alpha-masked and outside the stable viewer shell', () => {
  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  const galaxy = source('src/components/angel-gift/GalaxyPool.tsx')
  const clock = source('src/components/angel-gift/useAngelGiftMotion.ts')
  const screen = source('src/components/AngelGiftScreen.tsx')
  assert.match(material, /<Mask mode="alpha" mask=\{<SkiaImage/)
  assert.match(material, /owned && active && !reduced/)
  assert.match(material, /active && badge\.isOwned && !reduced && quality < 2/)
  assert.match(material, /<Animated\.View style=\{tilt\}><BadgeArtwork/)
  assert.doesNotMatch(material, /<Animated\.View[^>]*styles\.viewer|metalShimmer|tiltSpecular/)
  assert.match(material, /subscription\?\.remove\(\)/)
  assert.match(material, /filterBadgeMotion/)
  assert.match(material, /size \* 0\.035/)
  assert.match(screen, /onViewableItemsChanged/)
  assert.match(screen, /visibleIds\.has\(item\.id\)/)
  assert.match(clock, /useFrameCallback/)
  assert.match(clock, /frames\.setActive\(active && !reduced\)/)
  assert.match(clock, /0\.035 \+ charge\.value/)
  assert.match(galaxy, /GALAXY_STAR_ARMS/)
  assert.match(galaxy, /Math\.sin\(clock\.value/)
  assert.doesNotMatch(material + galaxy + clock, /setInterval|setTimeout|Math\.random|fps\s*[:=]/i)
  assert.doesNotMatch(material, /setState|setMotion/)
})
