import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {
  BRAND_COPY,
  LAUNCH_PARTICLE_DESCRIPTORS,
  LAUNCH_TIMINGS,
  canFinishLaunch,
  shouldShowLaunchLoading,
} from '../src/lib/branded-launch'

const root = path.resolve(import.meta.dirname, '..')

test('brand order is fixed and exact', () => {
  assert.deepEqual(Object.values(BRAND_COPY), ['私家E院', 'ECFC', '时代为你留了座'])
})

test('particles are fixed, bounded, and one-shot', () => {
  assert.ok(LAUNCH_PARTICLE_DESCRIPTORS.length >= 8)
  assert.ok(LAUNCH_PARTICLE_DESCRIPTORS.length <= 18)
  assert.equal(new Set(LAUNCH_PARTICLE_DESCRIPTORS.map((particle) => particle.id)).size, LAUNCH_PARTICLE_DESCRIPTORS.length)
  assert.ok(LAUNCH_TIMINGS.particleDurationMs <= 1100)
  assert.ok(LAUNCH_TIMINGS.maxAnimationDurationMs <= 2000)
  const source = fs.readFileSync(path.join(root, 'src/components/LaunchParticles.tsx'), 'utf8')
  assert.doesNotMatch(source, /withRepeat|withLoop|setInterval|Math\.random/)
})

test('launch waits for both animation and bootstrap', () => {
  assert.equal(canFinishLaunch({ bootstrapReady: false, animationComplete: true }), false)
  assert.equal(canFinishLaunch({ bootstrapReady: true, animationComplete: false }), false)
  assert.equal(canFinishLaunch({ bootstrapReady: true, animationComplete: true }), true)
  assert.equal(shouldShowLaunchLoading({ bootstrapReady: false, animationComplete: true }), true)
  assert.equal(shouldShowLaunchLoading({ bootstrapReady: true, animationComplete: true }), false)
})

test('reduced motion is explicitly supported by the branded screen', () => {
  const source = fs.readFileSync(path.join(root, 'src/components/BrandedLaunchScreen.tsx'), 'utf8')
  assert.match(source, /isReduceMotionEnabled/)
  assert.match(source, /reduceMotion/)
  assert.match(source, /ActivityIndicator/)
})

test('launch UI worklets do not call captured JS helpers and schedule callbacks on RN', () => {
  const source = fs.readFileSync(path.join(root, 'src/components/BrandedLaunchScreen.tsx'), 'utf8')
  const worklets = [...source.matchAll(/useAnimatedStyle\(\(\) => \{([\s\S]*?)\n  \}\)/g)].map((match) => match[1])
  assert.equal(worklets.length, 3)
  for (const worklet of worklets) {
    const directCalls = [...worklet.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)].map((match) => match[1])
    assert.deepEqual(directCalls, [])
  }
  assert.match(source, /import \{ scheduleOnRN \} from 'react-native-worklets'/)
  assert.equal([...source.matchAll(/scheduleOnRN\(/g)].length, 2)
  assert.doesNotMatch(source, /\b(runOnJS|clamp01)\b/)
  assert.match(source, /hasReportedAnimationComplete/)
})

test('root owns native splash and preserves beta/auth bootstrap order', () => {
  const source = fs.readFileSync(path.join(root, 'app/_layout.tsx'), 'utf8')
  assert.match(source, /preventAutoHideAsync/)
  assert.match(source, /hideAsync/)
  assert.match(source, /BetaAccessProvider/)
  assert.match(source, /AuthProvider/)
  assert.match(source, /BrandedLaunchScreen/)
  assert.match(source, /status !== 'booting'/)
})

test('native splash uses a white background asset instead of the placeholder artwork', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')) as {
    expo: { plugins: (string | [string, Record<string, unknown>])[] }
  }
  const splashPlugin = config.expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen') as [string, Record<string, unknown>] | undefined
  assert.ok(splashPlugin)
  assert.equal(splashPlugin[1].image, './assets/images/splash-background.png')
  assert.equal(splashPlugin[1].imageWidth, 1)
  assert.equal(splashPlugin[1].backgroundColor, '#FFFFFF')
})
