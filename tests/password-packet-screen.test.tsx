import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import React from 'react'
import ts from 'typescript'
import * as rules from '../src/lib/password-packet'

const require = createRequire(import.meta.url)
type NodeInstance = { props: Record<string, unknown>; findAllByType(t: string): NodeInstance[] }
const { create, act } = require('react-test-renderer') as {
  create(e: React.ReactElement): { root: NodeInstance; update(e: React.ReactElement): void; unmount(): void }
  act(fn: () => void | Promise<void>): Promise<void>
}
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const code = ts.transpileModule(readFileSync('app/password-packet.tsx', 'utf8'), {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const receipt = {
  id: 'r1',
  packetId: 'p',
  createdAt: '2026-01-01',
  status: 'GRANTED',
  pointsAmount: 77,
  reward: { type: 'POINTS', pointsAmount: 77 },
}
async function renderPacket() {
  let account = 'a',
    mode = 'fail',
    attempts = 0,
    openings = 0
  const calls: string[] = [],
    keys = new Map<string, string>()
  const packet = {
    id: 'p',
    name: '隔离红包',
    theme: 'WINE',
    startsAt: '2026-01-01',
    status: 'ACTIVE',
    remaining: 3,
    recipients: 0,
    perUser: 1,
    mine: [] as (typeof receipt)[],
  }
  const apiClient = {
    getSessionGeneration: () => account,
    get: async () => ({ records: [] }),
    post: async (path: string, b: { action: string; password: string; requestKey?: string }) => {
      assert.equal(path, rules.endpoint)
      calls.push(b.action)
      if (b.password !== '测试') throw new Error('口令错误')
      if (b.action === 'LOOKUP') return { ...packet }
      assert.equal(b.action, 'CLAIM')
      assert.equal(b.requestKey, 'request-1')
      if (mode === 'fail') throw new Error('timeout')
      if (mode === 'lost') {
        packet.mine = [receipt]
        throw new Error('response lost')
      }
      return receipt
    },
  }
  const listen = { addEventListener: () => ({ remove() {} }) }
  const modules: Record<string, unknown> = {
    react: React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': {
      AppState: listen,
      BackHandler: listen,
      Keyboard: { dismiss() {} },
      KeyboardAvoidingView: 'KeyboardAvoidingView',
      Pressable: 'Pressable',
      Text: 'Text',
      TextInput: 'TextInput',
      View: 'View',
      ScrollView: 'ScrollView',
      StyleSheet: { create: (v: unknown) => v },
      Animated: {
        View: 'AnimatedView',
        Value: class {
          interpolate() {}
          setValue() {}
          stopAnimation() {}
        },
        spring: () => ({ start() {} }),
        timing: () => ({
          start() {
            openings++
          },
        }),
      },
    },
    'expo-router': { Stack: { Screen: 'Screen' }, useFocusEffect: (f: () => void) => React.useEffect(f, [f]) },
    'expo-crypto': { randomUUID: () => 'request-' + ++attempts },
    'expo-clipboard': { getStringAsync: async () => '  测试\n' },
    'expo-secure-store': {
      getItemAsync: async (k: string) => keys.get(k),
      setItemAsync: async (k: string, v: string) => keys.set(k, v),
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0 }) },
    '@/src/auth/AuthProvider': { useAuth: () => ({ user: { id: account } }) },
    '@/src/api/client': { apiClient, ApiError: Error, getUserFacingErrorMessage: (e: Error) => e.message },
    '@/src/components/Avatar': { Avatar: 'Avatar' },
    '@/src/lib/media-url': { resolveMediaUrl: () => null },
    '@/src/theme': { useAppTheme: () => ({ colors: {} }) },
    '@/src/lib/password-packet': rules,
  }
  const exports = { default: null as unknown as React.ComponentType }
  runInNewContext(code, {
    exports,
    require: (id: string) => {
      assert.ok(id in modules, id)
      return modules[id]
    },
  })
  let tree!: ReturnType<typeof create>
  await act(() => {
    tree = create(React.createElement(exports.default))
  })
  const button = (label: string) =>
    tree.root
      .findAllByType('Pressable')
      .find(
        (n) =>
          n.props.accessibilityLabel === label || n.findAllByType('Text').some((t) => t.props.children === label),
      )
  const click = async (label: string, times = 1) => {
    const b = button(label)
    assert.ok(b, label)
    assert.ok(!b.props.disabled)
    await act(() => {
      for (let n = 0; n < times; n++) (b.props.onPress as () => void)()
    })
  }
  const text = (value: string) => tree.root.findAllByType('Text').some((t) => t.props.children === value)
  return {
    submitNative: (text: string) => act(() => {
      const submit = tree.root.findAllByType('TextInput')[0].props.onSubmitEditing as
        (event: { nativeEvent: { text: string } }) => void
      submit({ nativeEvent: { text } })
    }),
    calls,
    click,
    button,
    text,
    mode: (v: string) => {
      mode = v
    },
    openings: () => openings,
    switchUser: () =>
      act(() => {
        account = 'b'
        tree.update(React.createElement(exports.default))
      }),
    close: () => act(() => tree.unmount()),
  }
}
test('native screen: paste, read only preview, tap storm, timeout, reconcile and explicit retry', async () => {
  const h = await renderPacket()
  await h.click('粘贴口令')
  await h.click('查看红包')
  assert.deepEqual(h.calls, ['LOOKUP'])
  await h.click('开红包', 30)
  assert.deepEqual(h.calls, ['LOOKUP', 'CLAIM'])
  assert.equal(h.openings(), 0)
  assert.ok(!h.button('开红包'))
  await h.click('查询到账状态')
  h.mode('success')
  await h.click('开红包')
  assert.deepEqual(h.calls, ['LOOKUP', 'CLAIM', 'LOOKUP', 'CLAIM'])
  assert.equal(h.openings(), 1)
  assert.ok(h.text('挂号费 +77'))
  assert.ok(!h.button('开红包'))
  await h.switchUser()
  assert.ok(!h.text('挂号费 +77'))
  assert.ok(h.button('查看红包'))
  await h.close()
})
test('lost committed response is restored without another grant or premature animation', async () => {
  const h = await renderPacket()
  await h.click('粘贴口令')
  await h.click('查看红包')
  h.mode('lost')
  await h.click('开红包')
  assert.ok(!h.text('挂号费 +77'))
  await h.click('查询到账状态')
  assert.ok(h.text('挂号费 +77'))
  assert.equal(h.openings(), 0)
  assert.ok(!h.button('开红包'))
  assert.deepEqual(h.calls, ['LOOKUP', 'CLAIM', 'LOOKUP'])
  await h.close()
})

test('IME submit uses the native event text before the last change render, also for the subsequent claim', async () => {
  const h = await renderPacket()
  await h.submitNative('  测试\n')
  assert.ok(h.button('开红包'))
  h.mode('success')
  await h.click('开红包')
  assert.ok(h.text('挂号费 +77'))
  assert.deepEqual(h.calls, ['LOOKUP', 'CLAIM'])
  await h.close()
})
