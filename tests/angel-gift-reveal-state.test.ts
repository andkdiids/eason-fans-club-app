import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { angelGiftRevealHeading, isAngelGiftDrawLocked, isAngelGiftRevealActive, isAngelGiftRevealCopyVisible, transitionAngelGiftReveal, type AngelGiftRevealPhase } from '../src/lib/angel-gift-reveal'
import { ANGEL_GIFT_RARITY_ORDER, angelGiftRevealStyle, fullscreenBurstRadius, getRevealPopupWidth } from '../src/lib/angel-gift-material'

const source = (path: string) => readFileSync(path, 'utf8')

test('Angel Gift reveal uses one continuous UI-thread sequence and exposes results during popup entry', () => {
  const transitions: [AngelGiftRevealPhase, Parameters<typeof transitionAngelGiftReveal>[1], AngelGiftRevealPhase][] = [
    ['IDLE', 'START', 'REQUESTING'],
    ['REQUESTING', 'REQUEST_STARTED', 'GALAXY_CHARGE'],
    ['GALAXY_CHARGE', 'READY', 'LIGHT_ACCELERATION'],
    ['LIGHT_ACCELERATION', 'CARD_REVEALED', 'BADGE_POPUP'],
    ['LIGHT_ACCELERATION', 'REVEAL_COMPLETE', 'RESULT_IDLE'],
    ['BADGE_POPUP', 'REVEAL_COMPLETE', 'RESULT_IDLE'],
    ['BADGE_POPUP', 'RESET', 'IDLE'],
    ['RESULT_IDLE', 'RESET', 'IDLE'],
  ]
  for (const [from, event, expected] of transitions) assert.equal(transitionAngelGiftReveal(from, event), expected)
  for (const phase of ['REQUESTING', 'GALAXY_CHARGE', 'LIGHT_ACCELERATION', 'BADGE_POPUP', 'RESULT_IDLE'] as const) {
    assert.equal(isAngelGiftDrawLocked(phase), true)
    assert.equal(isAngelGiftRevealActive(phase), true)
  }
  for (const phase of ['IDLE', 'ERROR'] as const) {
    assert.equal(isAngelGiftDrawLocked(phase), false)
    assert.equal(isAngelGiftRevealActive(phase), false)
  }
  assert.equal(transitionAngelGiftReveal('REQUESTING', 'FAILED'), 'ERROR')
  assert.equal(transitionAngelGiftReveal('ERROR', 'RESET'), 'IDLE')
  assert.equal(transitionAngelGiftReveal('ERROR', 'START'), 'REQUESTING')
})

test('all draw phases hide text until the result card appears, and the modal does not fade through the page', () => {
  for (const phase of ['REQUESTING', 'GALAXY_CHARGE', 'LIGHT_ACCELERATION'] as const) {
    assert.equal(isAngelGiftRevealCopyVisible(phase), false, phase)
  }
  for (const phase of ['BADGE_POPUP', 'RESULT_IDLE', 'ERROR'] as const) {
    assert.equal(isAngelGiftRevealCopyVisible(phase), true, phase)
  }
  const reveal = source('src/components/angel-gift/AngelGiftReveal.tsx')
  assert.match(reveal, /animationType="none"/)
  assert.match(reveal, /showRevealCopy \? <View style=\{styles\.topBar\}/)
  assert.doesNotMatch(reveal, /正在连接奖池|命运正在揭晓|结果由服务器确认后揭晓|styles\.loadingCopy/)
})

test('new and duplicate reveal labels use only server result flags', () => {
  assert.equal(angelGiftRevealHeading(true, false), '获得新勋章')
  assert.equal(angelGiftRevealHeading(false, true), '重复收藏')
  assert.equal(angelGiftRevealHeading(false, false), '本次结果')
})

test('actual badge rarity values map to distinct reveal profiles without adding reward tiers', () => {
  assert.deepEqual(ANGEL_GIFT_RARITY_ORDER, ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'LIMITED'])
  const styles = ANGEL_GIFT_RARITY_ORDER.map(angelGiftRevealStyle)
  assert.equal(new Set(styles.map((style) => style.primary)).size, styles.length)
  assert.deepEqual(styles.map((style) => style.rarity), [...ANGEL_GIFT_RARITY_ORDER])
  assert.deepEqual(styles.map((style) => style.rayCount), [6, 8, 10, 12, 16])
  assert.deepEqual(styles.map((style) => style.particleCount), [8, 12, 16, 20, 24])
  assert.equal(angelGiftRevealStyle('UNKNOWN').rarity, 'COMMON')
})

test('fullscreen burst expands past viewport corners and result popup stays within mobile width', () => {
  for (const [width, height] of [[320, 720], [384, 854], [430, 932]]) {
    const radius = fullscreenBurstRadius(width, height, 1)
    assert.ok(radius > Math.hypot(width, height) / 2)
    const popup = getRevealPopupWidth(width)
    assert.ok(popup <= width * 0.84)
    assert.ok(popup >= width * 0.72)
  }
})

test('server response, image readiness, and minimum galaxy charge still gate the reveal', () => {
  const screen = source('src/components/AngelGiftScreen.tsx')
  const reveal = source('src/components/angel-gift/AngelGiftReveal.tsx')
  assert.match(screen, /phaseRef\.current === 'GALAXY_CHARGE' && state\.result && state\.image && state\.charge/)
  assert.match(screen, /angelGiftApi\.draw\(\{ campaignId: request\.campaignId, idempotencyKey: request\.idempotencyKey, drawCount: request\.drawCount \}\)/)
  assert.match(screen, /readiness\.current\.result = true/)
  assert.match(screen, /readiness\.current\.image = true/)
  assert.match(screen, /readiness\.current\.charge = true/)
  assert.match(reveal, /onMinimumChargeElapsed/)
  assert.match(reveal, /onReady=\{reportBadgeReady\}/)
  assert.match(reveal, /onLoadError=\{reportBadgeReady\}/)
})

test('skip fast-forwards an active animation without skipping the server result', () => {
  const activePhases: AngelGiftRevealPhase[] = ['REQUESTING', 'GALAXY_CHARGE', 'LIGHT_ACCELERATION', 'BADGE_POPUP']
  for (const phase of activePhases) assert.equal(transitionAngelGiftReveal(phase, 'SKIP'), 'RESULT_IDLE', phase)
  assert.equal(transitionAngelGiftReveal('IDLE', 'SKIP'), 'IDLE')
  assert.equal(transitionAngelGiftReveal('ERROR', 'SKIP'), 'ERROR')
  assert.equal(transitionAngelGiftReveal('RESULT_IDLE', 'SKIP'), 'RESULT_IDLE')

  const screen = source('src/components/AngelGiftScreen.tsx')
  assert.match(screen, /if \(!drawResultRef\.current\) \{\s*skipRequested\.current = true/)
  assert.match(screen, /drawResultRef\.current = result\.draw/)
  assert.match(screen, /onSkip=\{skipReveal\}/)
  assert.match(screen, /angelGiftApi\.draw\(\{ campaignId: request\.campaignId, idempotencyKey: request\.idempotencyKey, drawCount: request\.drawCount \}\)/)
})

test('full-screen light, rarity reveal, short whiteout, and a compact reward popup replace the old meteor and full-screen badge', () => {
  const reveal = source('src/components/angel-gift/AngelGiftReveal.tsx')
  assert.match(reveal, /<Modal visible=\{visible\}/)
  assert.match(reveal, /statusBarTranslucent/)
  assert.match(reveal, /<Circle c=\{vec\(centerX, centerY\)\} r=\{haloRadius\}/)
  assert.match(reveal, /<Line key=\{'ray-' \+ ray\.index\}/)
  assert.match(reveal, /<Group transform=\{particleTransform\}/)
  assert.match(reveal, /particles\.map\(\(particle\)/)
  assert.match(reveal, /const revealSceneOpacity = useDerivedValue/)
  assert.match(reveal, /revealTimeline\.value = withTiming\(1, \{ duration: reduced \? 550 : 1150 \}/)
  assert.match(reveal, /useAnimatedReaction/)
  assert.doesNotMatch(reveal, /withSequence|withSpring/)
  assert.match(reveal, /styles\.whiteout/)
  assert.match(reveal, /styles\.popup/)
  assert.match(reveal, /width: popupWidth/)
  assert.match(reveal, /activeRayCount/)
  assert.match(reveal, /activeParticleCount/)
  assert.match(reveal, /backgroundColor: theme\.colors\.background/)
  assert.match(reveal, /backgroundColor: theme\.colors\.surface/)
  assert.doesNotMatch(reveal, /#F6F2E9|#FFFCF5|#F6F1E7|#FFF9E8/)
  assert.doesNotMatch(reveal, /METEOR_APPROACH|meteorHead|meteorTail|<BadgeArtwork[^\n]*size=\{width\}/)
  assert.match(reveal, /<View style=\{styles\.actions\}/)
  assert.match(reveal, /shadowOpacity: 0\.07, shadowRadius: 8/)
  assert.match(reveal, /onRequestClose=\{resultReady \|\| isFailure \? onDismiss : onSkip\}/)
  assert.match(reveal, /REVEAL_CARD_START = 0\.82/)
  assert.match(reveal, /收下/)
  assert.match(reveal, /查看收藏/)
  assert.match(reveal, /再抽一次/)
  assert.match(reveal, /GestureHandlerRootView style=\{styles\.modalRoot\} unstable_forceActive/)
})

test('Android badge viewer keeps the medal front-facing with bounded device tilt and reports diagnostics only in development', () => {
  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  const surface = source('src/components/angel-gift/CollectorCardSurface.tsx')
  const preview = source('app/angel-gift/reveal-preview.tsx')
  assert.match(material, /<GestureHandlerRootView style=\{styles\.modalRoot\} unstable_forceActive>/)
  assert.match(material, /Gesture\.Pan\(\)\.minDistance\(2\)/)
  assert.match(material, /resolveBadgeTilt\(reference\.value, angles, orientation\)/)
  assert.match(material, /rotateX: `\$\{rotateX\.value\}deg`/)
  assert.match(material, /rotateY: `\$\{rotateY\.value\}deg`/)
  assert.doesNotMatch(material, /Gesture\.Rotation|rotateZ|touchRotation|quaternion|matrix:/i)
  assert.match(material, /pointerEvents="none"/)
  assert.match(material, /__DEV__ \? <Text pointerEvents="none" style=\{\[styles\.diagnostic/)
  for (const label of ['sensorX', 'sensorY', 'effectiveTiltX', 'effectiveTiltY', 'lightX', 'lightY']) assert.ok(material.includes(label), label)
  assert.match(material, /useAnimatedSensor\(SensorType\.ROTATION, \{ interval: 'auto'/)
  assert.match(material, /AppState\.addEventListener\('change'/)
  assert.match(surface, /tiltY\?\.value/)
  assert.match(surface, /tiltX\?\.value/)
  assert.match(surface, /pearlescentEnd/)
  assert.match(preview, /if \(!__DEV__\) return <Redirect href="\/angel-gift" \/>/)
  assert.match(preview, /ANGEL_GIFT_RARITY_ORDER\.map/)
  assert.match(preview, /不发送抽取请求/)
})
