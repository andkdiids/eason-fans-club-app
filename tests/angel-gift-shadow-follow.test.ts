import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('viewer card and its shadow share the same bounded pose and outer gesture transform', () => {
  const source = readFileSync('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')
  const outerStyle = source.match(/^\s*viewerCardFrame:\s*\{(.*)\},$/m)?.[1] ?? ''
  const rotatingStyle = source.match(/^\s*rotationLayer:\s*\{(.*)\},$/m)?.[1] ?? ''

  assert.ok(outerStyle && rotatingStyle, 'viewer styles must exist')
  assert.doesNotMatch(outerStyle, /shadowColor|shadowOpacity|shadowRadius|shadowOffset|elevation/)
  assert.match(rotatingStyle, /shadowColor/)
  assert.match(rotatingStyle, /shadowOpacity:\s*0\.015/)
  assert.match(rotatingStyle, /shadowRadius:\s*3/)
  assert.match(rotatingStyle, /elevation:\s*0\.5/)

  // Pan/zoom wraps the rotating parent. Its native shadow and the card surface
  // therefore receive the same translation, scale, perspective and X/Y tilt.
  assert.match(source, /<Animated\.View style=\{\[styles\.viewerCardFrame, \{ width, height: width \* 1\.5 \}, cardFrame\]\}>[\s\S]*?<Animated\.View style=\{\[styles\.rotationLayer, cardRotation\]\}>\s*<CollectorCardSurface/)
  assert.match(source, /const cardRotation = useAnimatedStyle\(\(\) => \(\{ transform: \[\s*\{ perspective: 1100 \}, \{ rotateX: `\$\{rotateX\.value\}deg` \}, \{ rotateY: `\$\{rotateY\.value\}deg` \}/)
  assert.match(source, /<BadgeArtwork[^>]+mode="viewer"[^>]+rotateX=\{rotateX\} rotateY=\{rotateY\}/)
  assert.doesNotMatch(source, /shadowParallax|viewerShadow|rotateZ|Gesture\.Rotation/)
})
