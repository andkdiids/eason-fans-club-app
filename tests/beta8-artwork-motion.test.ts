import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MIN_TITLE_QUOTE_GAP, resolvePrescriptionVisual } from '../src/lib/prescription-visual-spec'
import { badgeFoilStyle, badgeMaterialTracking, badgeTiltGlowIntensity, galaxyPoolCoreStarFrame, galaxyPoolGeometry, GALAXY_QUALITY, GALAXY_SHOOTING_STARS, GALAXY_STAR_ARMS, GALAXY_STAR_LAYERS, INITIAL_FRAME_QUALITY, readBadgeMotionAngles, relativeBadgeMotionAngles, resolveBadgeTilt, sampleFrameQuality, shouldRunBadgeMotion } from '../src/lib/angel-gift-material'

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

test('device pitch and roll map to small centered front-facing badge tilt while yaw is ignored', () => {
  const reference = { alpha: 0, beta: 0, gamma: 0 }
  assert.deepEqual(resolveBadgeTilt(reference, reference), { x: 0, y: 0 })
  const pitch = resolveBadgeTilt(reference, { alpha: 0, beta: 10 * Math.PI / 180, gamma: 0 })
  const roll = resolveBadgeTilt(reference, { alpha: 0, beta: 0, gamma: 10 * Math.PI / 180 })
  assert.ok(pitch.x < -5.5 && pitch.x > -7)
  assert.equal(pitch.y, 0)
  assert.equal(roll.x, 0)
  assert.ok(roll.y > 5.5 && roll.y < 7)
  assert.deepEqual(resolveBadgeTilt(reference, { alpha: Math.PI, beta: 0, gamma: 0 }), { x: 0, y: 0 })

  for (const beta of [-Math.PI, -1, -0.2, 0, 0.2, 1, Math.PI]) {
    for (const gamma of [-Math.PI, -1, -0.2, 0, 0.2, 1, Math.PI]) {
      const tilt = resolveBadgeTilt(reference, { alpha: 1.4, beta, gamma })
      assert.ok(tilt.x >= -20 && tilt.x <= 20)
      assert.ok(tilt.y >= -15 && tilt.y <= 15)
    }
  }
  assert.deepEqual(readBadgeMotionAngles({ rotation: { alpha: 0.1, beta: 0.2, gamma: 0.3 } }), { alpha: 0, beta: 0.2, gamma: 0.3 })
  assert.deepEqual(readBadgeMotionAngles({ rotation: { beta: 0.2, gamma: 0.3 } }), { alpha: 0, beta: 0.2, gamma: 0.3 })
  assert.equal(readBadgeMotionAngles(undefined), null)
  assert.equal(readBadgeMotionAngles({ rotation: undefined }), null)
  assert.equal(readBadgeMotionAngles({ rotation: { beta: Number.NaN, gamma: 20 } }), null)
  assert.equal(readBadgeMotionAngles({ rotation: { beta: 10, gamma: Number.POSITIVE_INFINITY } }), null)
})

test('angle wrap stays continuous, orientation changes remap tilt, and the badge never accumulates a full turn', () => {
  const plus179 = { alpha: 0, beta: 179 * Math.PI / 180, gamma: 0 }
  const minus179 = { alpha: 0, beta: -179 * Math.PI / 180, gamma: 0 }
  assert.equal(relativeBadgeMotionAngles(plus179, minus179).pitch, 2)
  assert.ok(Math.abs(resolveBadgeTilt(plus179, minus179).x) < 2)
  const rotated = relativeBadgeMotionAngles({ alpha: 0, beta: 0, gamma: 0 }, { alpha: 0, beta: 0.2, gamma: 0.3 }, 90)
  assert.ok(Math.abs(rotated.pitch - 0.3 * 180 / Math.PI) < 1e-10)
  assert.ok(Math.abs(rotated.roll + 0.2 * 180 / Math.PI) < 1e-10)
  const reference = { alpha: 0, beta: 0, gamma: 0 }
  let previous = resolveBadgeTilt(reference, reference)
  let maxStep = 0
  for (let degree = 1; degree <= 360; degree += 1) {
    const tilt = resolveBadgeTilt(reference, { alpha: degree * Math.PI / 180, beta: degree * Math.PI / 180, gamma: 0 })
    assert.ok(tilt.x >= -20 && tilt.x <= 20)
    maxStep = Math.max(maxStep, Math.abs(tilt.x - previous.x))
    previous = tilt
  }
  assert.ok(maxStep < 1, `bounded tilt should remain continuous around a full sensor turn, saw ${maxStep}`)
  assert.ok(Math.abs(previous.x) < 0.001, 'one complete sensor turn returns to the centered front view')
  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  assert.match(material, /Gesture\.Pan\(\)\.minDistance\(2\)/)
  assert.match(material, /rotateX: `\$\{rotateX\.value\}deg`/)
  assert.match(material, /rotateY: `\$\{rotateY\.value\}deg`/)
  assert.doesNotMatch(material, /rotateZ|Gesture\.Rotation|touchRotation|quaternion|matrix:/i)
  assert.match(material, /resolveBadgeTilt\(reference\.value, angles, orientation\)/)
  assert.match(material, /resolveBadgeDragTilt\(/)
  assert.match(material, /Gesture\.Simultaneous\(pan, pinch\)/)
  assert.doesNotMatch(material, /Gesture\.Tap\(\)\.numberOfTaps\(2\)/)
})

test('sensor lifecycle pauses outside foreground, resumes with a fresh reference and removes both listeners', () => {
  assert.equal(shouldRunBadgeMotion(true, 'active'), true)
  assert.equal(shouldRunBadgeMotion(true, 'background'), false)
  assert.equal(shouldRunBadgeMotion(false, 'active'), false)
  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  assert.match(material, /useAnimatedSensor\(SensorType\.ROTATION, \{ interval: 'auto'/)
  assert.match(material, /AppState\.addEventListener\('change'/)
  assert.match(material, /if \(appState === 'active'\) void startSensor\(\)/)
  assert.match(material, /else stopSensor\(\)/)
  assert.match(material, /appStateSubscription\.remove\(\)/)
  assert.match(material, /sensorEnabled \? <BadgeMotionSensor/)
  assert.match(material, /useSharedValue<BadgeMotionAngles \| null>\(null\)/)
  assert.match(material, /if \(appState === 'active'\) void startSensor\(\)/)
})

test('missing or invalid motion data leaves a static badge and cannot affect server draw behavior', () => {
  assert.equal(readBadgeMotionAngles(undefined), null)
  assert.equal(readBadgeMotionAngles({ rotation: { alpha: 0, beta: 0, gamma: Number.POSITIVE_INFINITY } }), null)
  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  const screen = source('src/components/AngelGiftScreen.tsx')
  assert.match(material, /the badge remains readable without tilt/)
  assert.match(material, /sensorX = useSharedValue\(0\)/)
  assert.match(material, /sensorY = useSharedValue\(0\)/)
  assert.match(material, /DeviceMotion\.isAvailableAsync\(\)/)
  assert.match(screen, /drawLock\.current \|\| \(!canDraw && !recovery\)/)
  assert.match(screen, /if \(recovery && !pendingDraw\) return/)
  assert.match(screen, /setDrawResult\(result\.draw\)/)
  assert.doesNotMatch(screen, /Math\.random|setBalance|balance\s*[-+]=/)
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
  assert.equal(GALAXY_STAR_LAYERS.length, 3)
  assert.ok(GALAXY_STAR_LAYERS.every((layer) => layer.length >= 36))
  assert.ok(GALAXY_SHOOTING_STARS.length >= 60)
  const geometries = [280, 360, 430].map(galaxyPoolGeometry)
  assert.ok(geometries.every((geometry) => geometry.height === 38 + 220 * geometry.scale))
  assert.ok(geometries.every((geometry) => geometry.centerY / geometry.scale === 102))
  assert.ok(geometries.every((geometry) => geometry.scale <= 1.08))
  for (const geometry of geometries) {
    const star = galaxyPoolCoreStarFrame(geometry)
    assert.equal(star.left + star.width / 2, geometry.centerX)
    assert.equal(star.top + star.height / 2, geometry.centerY)
  }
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

test('interactive badge glint follows tilt across the PNG instead of staying off-canvas', () => {
  const neutral = badgeMaterialTracking(0, 0)
  const leftTilt = badgeMaterialTracking(0, -9)
  const rightTilt = badgeMaterialTracking(0, 9)
  assert.ok(leftTilt.specularX < neutral.specularX)
  assert.ok(rightTilt.specularX > neutral.specularX)
  assert.ok(leftTilt.specularX >= 0 && leftTilt.specularX <= 1)
  assert.ok(rightTilt.specularX >= 0 && rightTilt.specularX <= 1)

  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  assert.match(material, /if \(mode === 'viewer'\)[\s\S]*?badgeMaterialTracking\(tiltX, tiltY\)/)
  assert.match(material, /const viewerBoost = mode === 'viewer' \? 1\.9 : 1/)
})

test('badge stars breathe at rest, brighten with tilt, and use a lighter viewer shadow', () => {
  assert.equal(badgeTiltGlowIntensity(0, 0), 0)
  assert.ok(badgeTiltGlowIntensity(4, 0) > 0)
  assert.equal(badgeTiltGlowIntensity(6, -6), 1)
  assert.equal(badgeTiltGlowIntensity(30, 30), 1)
  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  assert.match(material, /mode === 'viewer' && owned \? <Circle/)
  assert.match(material, /<RadialGradient/)
  assert.match(material, /function BadgeSparkles/)
  assert.match(material, /const pulse = 0\.5 \+/)
  assert.match(material, /const brightness = 0\.32 \+ intensity/)
  assert.match(material, /shadowOpacity: 0\.015, shadowRadius: 3/)
})

test('runtime boundaries keep animations native, visible-only, alpha-masked and outside the stable viewer shell', () => {
  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  const galaxy = source('src/components/angel-gift/GalaxyPool.tsx')
  const clock = source('src/components/angel-gift/useAngelGiftMotion.ts')
  const screen = source('src/components/AngelGiftScreen.tsx')
  const reveal = source('src/components/angel-gift/AngelGiftReveal.tsx')
  assert.match(material, /<Mask mode="alpha" mask=\{<SkiaImage/)
  assert.match(material, /owned && active/)
  assert.match(material, /active && quality < 2/)
  assert.match(material, /<Animated\.View collapsable=\{false\} style=\{\[styles\.cardTransformRoot/)
  assert.match(material, /<View style=\{\[styles\.viewerArtwork/)
  assert.match(material, /<View style=\{styles\.viewerInformation\}>/)
  assert.doesNotMatch(material, /badgeParallax/)
  assert.doesNotMatch(material, /shadowParallax|viewerShadow/)
  assert.match(material, /<CollectorCardSurface/)
  assert.match(material, /revealProgress/)
  assert.doesNotMatch(material, /<Animated\.View[^>]*style=\{tilt\}|metalShimmer|tiltSpecular/)
  assert.match(material, /sensorEnabled \? <BadgeMotionSensor/)
  assert.match(material, /AppState\.addEventListener\('change'/)
  assert.match(material, /useAnimatedSensor\(SensorType\.ROTATION, \{ interval: 'auto'/)
  assert.match(material, /rotateX: `\$\{rotateX\.value\}deg`/)
  assert.match(material, /rotateY: `\$\{rotateY\.value\}deg`/)
  assert.doesNotMatch(material, /Gesture\.Rotation|rotateZ|quaternion|matrix:/i)
  assert.match(material, /size \* \(0\.5 - tiltX \* 0\.035\)/)
  assert.match(material, /tiltY \* 0\.07/)
  assert.match(screen, /onViewableItemsChanged/)
  assert.match(screen, /visibleIds\.has\(item\.id\)/)
  assert.match(clock, /useFrameCallback/)
  assert.match(clock, /frames\.setActive\(\(active \|\| overlayActive\) && !reduced\)/)
  assert.match(clock, /0\.035 \+ charge\.value/)
  assert.match(galaxy, /GALAXY_STAR_ARMS/)
  assert.match(galaxy, /galaxyPoolGeometry/)
  assert.match(galaxy, /galaxyPoolCoreStarFrame\(geometry\)/)
  assert.match(galaxy, /allowFontScaling=\{false\}/)
  assert.match(galaxy, /GALAXY_STAR_LAYERS/)
  assert.match(galaxy, /active \? '✧' : '✦'/)
  assert.match(reveal, /<Modal visible=\{visible\}/)
  assert.match(reveal, /scheduleOnRN/)
  assert.match(reveal, /<Circle/)
  assert.match(reveal, /<RadialGradient/)
  assert.match(reveal, /backgroundColor: theme\.colors\.background/)
  assert.doesNotMatch(reveal, /panelProgress|CARD_EXPANDED/)
  assert.match(galaxy, /Math\.sin\(clock\.value/)
  assert.doesNotMatch(material + galaxy + clock, /setInterval|setTimeout|Math\.random|fps\s*[:=]/i)
  assert.doesNotMatch(material, /setState|setMotion/)
})
