import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const source = readFileSync('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')
const motionStart = source.indexOf('const MotionBadge = memo')
const motionEnd = source.indexOf('export function OwnedBadgeViewer', motionStart)
const motion = source.slice(motionStart, motionEnd)
const rootStart = motion.indexOf('<Animated.View collapsable={false} style={[styles.cardTransformRoot')
const rootEnd = motion.indexOf('</Animated.View>', rootStart)
const root = motion.slice(rootStart, rootEnd)

test('close, badge artwork, and all information are descendants of one native card transform root', () => {
  assert.ok(rootStart >= 0 && rootEnd > rootStart, 'one persistent native CardTransformRoot must wrap the full card')
  for (const selector of [
    '<CollectorCardSurface',
    '<BadgeArtwork',
    'viewerTitle',
    'rarityLabel} · 已拥有',
    'obtainedAt',
    'gestureHint',
    'GestureDetector gesture={closeTap}',
    '关闭勋章详情',
  ]) assert.ok(root.includes(selector), `${selector} must stay inside CardTransformRoot`)
})

test('CardTransformRoot is the sole owner of the card perspective and X/Y geometry', () => {
  assert.equal((motion.match(/\{ perspective: 1100 \}/g) ?? []).length, 1)
  assert.equal((motion.match(/\{ rotateX: `\$\{rotateX\.value\}deg` \}/g) ?? []).length, 1)
  assert.equal((motion.match(/\{ rotateY: `\$\{rotateY\.value\}deg` \}/g) ?? []).length, 1)
  assert.match(motion, /style=\{\[styles\.cardTransformRoot,[\s\S]*?cardTransform\]\}/)
  assert.doesNotMatch(motion, /badgeParallax|textAnimatedStyle|infoAnimatedStyle|rotateZ/)
})

test('card artwork and information share a stable local vertical layout with a fixed artwork gap', () => {
  const stylesStart = source.indexOf('const styles = StyleSheet.create')
  const styles = source.slice(stylesStart)
  assert.match(source, /<View style=\{\[styles\.viewerArtwork,[\s\S]*?<BadgeArtwork[\s\S]*?<\/View>\s*<View style=\{styles\.viewerInformation\}>[\s\S]*?viewerTitle[\s\S]*?viewerMeta[\s\S]*?gestureHint/)
  assert.match(styles, /viewerArtwork: \{ marginBottom: 24,[^}]*flexShrink: 0 \}/)
  assert.doesNotMatch(styles.match(/viewerInformation: \{([^}]+)\}/)?.[1] ?? '', /position:\s*['"]absolute|transform|rotateX|rotateY|perspective/)
})

test('close is a warm, card-local 48dp target and wins taps over pan and double tap', () => {
  assert.match(motion, /const closeTap = useMemo\(\(\) => Gesture\.Tap\(\)\.maxDuration\(400\)\.onEnd\(\(\) => \{\s*scheduleOnRN\(onClose\)/)
  assert.match(motion, /Gesture\.Pan\(\)\.minDistance\(2\)\.requireExternalGestureToFail\(closeTap\)/)
  assert.match(motion, /Gesture\.Tap\(\)\.numberOfTaps\(2\)\.requireExternalGestureToFail\(closeTap\)/)
  assert.match(root, /accessibilityRole="button" accessibilityLabel="关闭勋章详情" onAccessibilityTap=\{onClose\} style=\{styles\.cardCloseButton\}/)
  const closeStyle = source.match(/cardCloseButton: \{([^}]+)\}/)?.[1] ?? ''
  assert.match(closeStyle, /position: 'absolute'/)
  assert.match(closeStyle, /top: 8, right: 8/)
  assert.match(closeStyle, /width: 48, height: 48/)
  assert.match(source, /cardCloseGlyph: \{ color: '#5A554C'/)
  assert.doesNotMatch(source, /viewerClose|insets\.top.*close|>关闭</)
})

test('shadow shares the same card root and light tracking stays material-only', () => {
  const rootStyle = source.match(/cardTransformRoot: \{([^}]+)\}/)?.[1] ?? ''
  assert.match(rootStyle, /shadowColor/)
  assert.match(rootStyle, /shadowRadius: 3/)
  assert.match(root, /CollectorCardSurface[^>]+tiltX=\{rotateX\} tiltY=\{rotateY\}/)
  assert.match(root, /BadgeArtwork[^>]+rotateX=\{rotateX\} rotateY=\{rotateY\}/)
  assert.match(source, /getBadgeRarityLabel\(badge\.rarity\)/)
})
