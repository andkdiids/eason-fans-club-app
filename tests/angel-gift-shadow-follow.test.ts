import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('viewer card and its shadow share the same bounded pose and outer gesture transform', () => {
  const source = readFileSync('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')
  const outerStyle = source.match(/^\s*cardTransformRoot:\s*\{(.*)\},$/m)?.[1] ?? ''

  assert.ok(outerStyle, 'viewer card style must exist')
  assert.match(outerStyle, /shadowColor/)
  assert.match(outerStyle, /shadowOpacity:\s*0\.015/)
  assert.match(outerStyle, /shadowRadius:\s*3/)
  assert.match(outerStyle, /elevation:\s*0\.5/)

  // The card shadow and surface share one outer animated view, so perspective,
  // pan, bounded X/Y tilt and zoom stay aligned without a second animation path.
  assert.match(source, /<Animated\.View collapsable=\{false\} style=\{\[styles\.cardTransformRoot, \{ width, height: width \* 1\.5 \}, cardTransform\]\}>[\s\S]*?<CollectorCardSurface/)
  assert.match(source, /const cardTransform = useAnimatedStyle\(\(\) => \(\{ transform: \[\s*\{ perspective: 1100 \}, \{ translateX: panX\.value \}, \{ translateY: panY\.value \},\s*\{ rotateX: `\$\{rotateX\.value\}deg` \}, \{ rotateY: `\$\{rotateY\.value\}deg` \}, \{ scale: zoom\.value \}/)
  assert.match(source, /<GestureDetector gesture=\{gestures\}>\s*<Animated\.View collapsable=\{false\} style=\{\[styles\.cardTransformRoot/)
  assert.match(source, /<BadgeArtwork[^>]+mode="viewer"[^>]+rotateX=\{rotateX\} rotateY=\{rotateY\}/)
  assert.match(source, /<GestureDetector gesture=\{closeTap\}>[\s\S]*?关闭勋章详情[\s\S]*?×[\s\S]*?<\/Animated\.View>/)
  assert.doesNotMatch(source, /rotationLayer|cardRotation|viewerShadow|viewerClose|rotateZ|Gesture\.Rotation|<Shadow\b|shadowOnly|resolveBadgeDepthPose/)
  assert.match(source, /const badgeArtworkMotion = useAnimatedStyle\(\(\) => \(\{ transform: \[\s*\{ translateX: rotateY\.value \* 1\.6 \},\s*\{ translateY: rotateX\.value \* 1\.45 \}/)
})
