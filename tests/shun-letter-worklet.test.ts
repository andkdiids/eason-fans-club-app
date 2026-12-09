import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import test from 'node:test'

const require = createRequire(import.meta.url)
const sourcePath = new URL('../src/components/shun-master/ShunLetterSendAnimation.tsx', import.meta.url)
const source = readFileSync(sourcePath, 'utf8')
const babel = require('@babel/core') as { transformSync: (text: string, options: object) => { code?: string } }
// Compile the actual production component with the locked Expo/Worklets plugin.
const compiled = babel.transformSync(source, {
  filename: fileURLToPath(sourcePath), configFile: false, babelrc: false,
  presets: [[require.resolve('babel-preset-expo'), { jsxRuntime: 'automatic' }]],
  plugins: [require.resolve('react-native-worklets/plugin'), require.resolve('@babel/plugin-transform-modules-commonjs')],
  caller: { name: 'metro', platform: 'android', supportsStaticESM: true },
})?.code
assert.ok(compiled, 'actual animation must compile')
const code: string = compiled

type Fn = ((...args: unknown[]) => unknown) & {
  __workletHash?: number; __initData?: { code: string }; __closure?: Record<string, unknown>
}

function renderUiFrame(progress: number, reducedMotion: boolean) {
  const hostFunctions = new Set<unknown>()
  function copyToUi(value: unknown, path: string): unknown {
    if (typeof value === 'function') {
      if (hostFunctions.has(value)) return value
      const fn = value as Fn
      if (!fn.__workletHash || !fn.__initData?.code) {
        return () => { throw new Error('UI_RUNTIME_REMOTE_FUNCTION: ' + path) }
      }
      const closure = Object.fromEntries(Object.entries(fn.__closure ?? {}).map(([key, child]) => [key, copyToUi(child, path + '.' + key)]))
      // Run the emitted worklet code in another JS realm; normal JS functions
      // stay remote/non-callable, matching the native failure we captured.
      const ui = runInNewContext('(' + fn.__initData.code + ')') as Fn
      return (...args: unknown[]) => ui.apply({ __closure: closure }, args)
    }
    if (Array.isArray(value)) return value.map((child, i) => copyToUi(child, path + '[' + i + ']'))
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, copyToUi(child, path + '.' + key)]))
    return value
  }
  const interpolate = (value: number, input: number[], output: number[]) => {
    if (value <= input[0]) return output[0]
    for (let i = 1; i < input.length; i++) if (value <= input[i]) return output[i - 1] + (output[i] - output[i - 1]) * (value - input[i - 1]) / (input[i] - input[i - 1])
    return output.at(-1)
  }
  hostFunctions.add(interpolate)
  const frames: unknown[] = []
  const modules: Record<string, unknown> = {
    react: { useCallback: (fn: unknown) => fn, useEffect: () => undefined, useRef: (current: unknown) => ({ current }) },
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable', StyleSheet: { create: (styles: unknown) => styles } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0 }) },
    '@/src/theme': { useAppTheme: () => ({ colors: { surface: '#fff', border: '#ddd', text: '#111' } }) },
    'react-native-reanimated': {
      __esModule: true, default: { View: 'AnimatedView' }, interpolate,
      Easing: { linear: (x: number) => x }, ReduceMotion: { System: 'system' },
      useReducedMotion: () => reducedMotion, useSharedValue: () => ({ value: progress }),
      withTiming: (value: unknown) => value,
      useAnimatedStyle: (fn: Fn) => {
        const ui = copyToUi(fn, 'animation') as Fn
        const frame = ui(); frames.push(frame); return frame
      },
    },
  }
  const module = { exports: {} as { ShunLetterSendAnimation: (props: object) => unknown } }
  runInNewContext(code, { global: { Error }, module, exports: module.exports, require: (id: string) => { if (id.startsWith('@babel/runtime/helpers/')) return require(id); assert.ok(id in modules, 'unexpected dependency ' + id); return modules[id] }, console, setTimeout, clearTimeout })
  module.exports.ShunLetterSendAnimation({ visible: true, message: '中文 English 😀', caption: '匿名留言', onDone: () => undefined })
  assert.equal(frames.length, 8, 'all eight native animation styles execute')
  function finite(value: unknown) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value))
    else if (Array.isArray(value)) value.forEach(finite)
    else if (value && typeof value === 'object') Object.values(value).forEach(finite)
  }
  frames.forEach(finite)
}

for (const reduced of [false, true]) {
  for (const progress of [0, 0.5, 1]) {
    test('actual letter worklets run across runtimes at ' + progress + ', reduced=' + reduced, () => renderUiFrame(progress, reduced))
  }
}
