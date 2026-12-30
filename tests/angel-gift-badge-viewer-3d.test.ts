import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const source = readFileSync('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')
const motionStart = source.indexOf('const MotionBadge = memo')
const motionEnd = source.indexOf('export function OwnedBadgeViewer', motionStart)
const motion = source.slice(motionStart, motionEnd)
const rootStart = motion.indexOf('<Animated.View collapsable={false} style={[styles.cardTransformRoot')
const rootEnd = motion.lastIndexOf('</Animated.View>')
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
  assert.doesNotMatch(motion, /textAnimatedStyle|infoAnimatedStyle|rotateZ/)
})

test('card artwork and information share a stable local vertical layout with a fixed artwork gap', () => {
  const stylesStart = source.indexOf('const styles = StyleSheet.create')
  const styles = source.slice(stylesStart)
  assert.match(source, /<View style=\{\[styles\.viewerArtwork,[\s\S]*?<BadgeArtwork[\s\S]*?<\/View>\s*<View style=\{styles\.viewerInformation\}>[\s\S]*?viewerTitle[\s\S]*?viewerMeta[\s\S]*?gestureHint/)
  assert.match(styles, /viewerArtwork: \{[^}]*marginBottom: 24,[^}]*flexShrink: 0 \}/)
  assert.doesNotMatch(styles.match(/viewerInformation: \{([^}]+)\}/)?.[1] ?? '', /position:\s*['"]absolute|transform|rotateX|rotateY|perspective/)
})

test('close is a warm, card-local 48dp target and wins taps over pan; double tap never zooms', () => {
  assert.match(motion, /const closeTap = useMemo\(\(\) => Gesture\.Tap\(\)\.maxDuration\(400\)\.onEnd\(\(\) => \{\s*scheduleOnRN\(onClose\)/)
  assert.match(motion, /Gesture\.Pan\(\)\.minDistance\(2\)\.requireExternalGestureToFail\(closeTap\)/)
  assert.doesNotMatch(motion, /numberOfTaps\(2\)/)
  assert.match(motion, /const pinch = Gesture\.Pinch\(\)/)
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
  assert.doesNotMatch(source, /<Shadow\b|shadowOnly|depthPose|resolveBadgeDepthPose/)
})

test('badge artwork keeps only the exact original RC4 translation micro-parallax', () => {
  assert.match(motion, /const badgeArtworkMotion = useAnimatedStyle\(\(\) => \(\{ transform: \[\s*\{ translateX: rotateY\.value \* 1\.6 \},\s*\{ translateY: rotateX\.value \* 1\.45 \},\s*\] \}\)\)/)
  const artworkLayerStart = root.indexOf('style={[StyleSheet.absoluteFill, badgeArtworkMotion]}')
  const artworkLayerEnd = root.indexOf('</Animated.View>', artworkLayerStart)
  const artworkLayer = root.slice(artworkLayerStart, artworkLayerEnd)
  assert.ok(artworkLayer.includes('<BadgeArtwork'), 'only the badge artwork uses the historical translation')
  assert.doesNotMatch(artworkLayer, /viewerInformation|viewerTitle|viewerMeta|cardCloseButton|rotateX:|rotateY:|rotateZ:/)
  assert.ok(artworkLayerEnd < root.indexOf('<View style={styles.viewerInformation}'))
  assert.ok(root.indexOf('viewerInformation') < root.indexOf('cardCloseButton'))
})

test('viewer metal highlight follows the shared tilt and is clipped to the badge alpha', () => {
  const specularStart = source.indexOf('function Specular(')
  const specularEnd = source.indexOf('function BadgeSparkle(', specularStart)
  const specular = source.slice(specularStart, specularEnd)
  assert.match(specular, /const tracking = badgeMaterialTracking\(tiltX, tiltY\)/)
  assert.match(specular, /return \{ x: size \* \(tracking\.specularX - 0\.7\), y: size \* \(tracking\.specularY - 0\.45\) \}/)
  assert.match(specular, /<Mask mode="alpha" mask=\{<SkiaImage image=\{image\} x=\{0\} y=\{0\} width=\{size\} height=\{size\} fit="contain" \/>\}>[\s\S]*?<LinearGradient start=\{start\} end=\{end\}/)
  assert.match(source, /BadgeArtwork[^>]+rotateX=\{rotateX\} rotateY=\{rotateY\}/)
  assert.doesNotMatch(source, /<Shadow\b|shadowOnly|depthPose|resolveBadgeDepthPose|badgeDepthLayer/)
})
