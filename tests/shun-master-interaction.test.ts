import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import TestRenderer, { act } from 'react-test-renderer'
import ts from 'typescript'

const source = readFileSync(new URL('../app/shun-master.tsx', import.meta.url), 'utf8')
const code = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
} }).outputText
const round = { id: 'round-1', amount: 2, recovered: 2, result: 'SUCCESS', canCapture: true, createdAt: '2026-11-23T10:00:00Z' }
const person = (uid: number) => ({ uid, nickname: 'EF ' + uid })
const motion = { duration: () => motion, reduceMotion: () => motion }
type ListRequest = { side: string; range: string; dateKey: string; cursor?: string; windowAt?: string; record?: string }

async function renderScreen(t: { after: (fn: () => Promise<void>) => void }, options = {
  record: undefined as string | undefined, dark: false, reduced: false, mode: 2,
}) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const requests: string[] = []
  const pages: ListRequest[] = []
  const starts: string[] = []
  const guesses: unknown[][] = []
  let remaining = 1
  let balance = 10
  let enabled = true
  let id = 0
  const modules: Record<string, unknown> = {
    react: React,
    'react/jsx-runtime': await import('react/jsx-runtime'),
    'expo-router': {
      useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]),
      useLocalSearchParams: () => ({ record: options.record }),
      Stack: { Screen: () => null },
    },
    'expo-crypto': { randomUUID: () => 'request-' + ++id },
    'react-native': {
      AppState: { addEventListener: () => ({ remove() {} }) },
      FlatList: ({ ListHeaderComponent, ListFooterComponent }: { ListHeaderComponent: React.ReactNode; ListFooterComponent: React.ReactNode }) =>
        React.createElement(React.Fragment, null, ListHeaderComponent, ListFooterComponent),
      Modal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => visible ? children : null,
      Pressable: 'button', Text: 'text', TextInput: 'input', View: 'view',
    },
    'react-native-reanimated': {
      __esModule: true, default: { View: 'animated' },
      FadeIn: motion, FadeOut: motion, ZoomIn: motion, FlipInYRight: motion,
      ReduceMotion: { System: 'system' },
      useReducedMotion: () => options.reduced,
      useSharedValue: (value: number) => React.useRef({ value }).current,
      useAnimatedStyle: (make: () => object) => make(),
      withSequence: () => 0, withTiming: () => 0,
    },
    'react-native-svg': { SvgXml: () => null },
    '@/src/theme': { useAppTheme: () => ({ isDark: options.dark }) },
    '@/src/api/client': { ApiError: class extends Error {} },
    '@/src/api/shun-master': { shunMasterApi: {
      status: async () => ({ enabled, balance, remaining, received: 0 }),
      records: async (request: ListRequest) => {
        pages.push(request)
        return { records: [], focused: request.record ? round : null, nextCursor: request.cursor ? null : 'next', windowAt: 'snapshot' }
      },
      attempt: async (requestId: string) => {
        requests.push(requestId)
        if (requests.length === 1) {
          remaining = 0
          balance = 12
          throw new Error('Response timed out after settlement')
        }
        return round
      },
      startCapture: async (id: string) => {
        starts.push(id)
        return { mode: options.mode, candidates: Array.from({ length: options.mode }, (_, index) => person(index + 1)) }
      },
      guess: async (...args: unknown[]) => { guesses.push(args); return { record: round } },
    } },
  }
  const module = { exports: {} as { default: React.ComponentType } }
  runInNewContext(code, {
    module, exports: module.exports, setInterval, clearInterval,
    require: (id: string) => {
      assert.ok(Object.hasOwn(modules, id), 'Unexpected test module ' + id)
      return modules[id]
    },
  })
  const element = React.createElement(module.exports.default)
  let tree!: TestRenderer.ReactTestRenderer
  await act(async () => { tree = TestRenderer.create(element) })
  t.after(async () => { await act(async () => tree.unmount()) })
  const button = (title: string) => {
    const match = tree.root.findAllByType('button' as React.ElementType).find(node => node.findByType('text' as React.ElementType).children[0] === title)
    assert.ok(match, title)
    return match
  }
  const press = async (title: string, twice = false) => {
    const node = button(title)
    assert.equal(node.props.disabled, false, title)
    await act(async () => { node.props.onPress(); if (twice) node.props.onPress() })
  }
  const hasText = (text: string) => JSON.stringify(tree.toJSON()).includes(text)
  return { tree, button, press, hasText, requests, pages, starts, guesses, rerender: () => act(async () => tree.update(React.createElement(module.exports.default))), closeGame: () => { enabled = false } }
}

test('double press sends one request and timeout on the last settled attempt replays the same id', async t => {
  const screen = await renderScreen(t, { record: undefined, dark: false, reduced: true, mode: 2 })
  await screen.press('顺一手', true)
  assert.deepEqual(screen.requests, ['request-1'])
  assert.ok(screen.hasText('我的挂号费 12 · 今日剩余 0'))
  await screen.press('重试顺取', true)
  assert.deepEqual(screen.requests, ['request-1', 'request-1'])
  assert.ok(screen.hasText('顺走啦！'))
  assert.equal(screen.button('再顺一手').props.disabled, true)
})

for (const mode of [2, 3]) {
  test('notification opens candidates once and server result controls the reveal in mode ' + mode, async t => {
    const screen = await renderScreen(t, { record: round.id, dark: mode === 3, reduced: mode === 3, mode })
    assert.deepEqual(screen.starts, [round.id])
    assert.ok(screen.hasText('抓捕 · ' + mode + ' 选一'))
    assert.ok(screen.hasText(mode === 3 ? '#252016' : '#fff6e4'))
    await screen.rerender()
    assert.deepEqual(screen.starts, [round.id])
    await screen.press('EF ' + mode, true)
    assert.deepEqual(screen.guesses, [[round.id, mode, mode]])
    assert.ok(screen.hasText('抓到你啦！'))
    assert.ok(screen.hasText('追回 2 挂号费'))
  })
}

test('filter restarts records and pagination keeps the server snapshot through the end', async t => {
  const screen = await renderScreen(t)
  await screen.press('昨天')
  assert.equal(screen.pages.at(-1)?.range, 'yesterday')
  await screen.press('加载更多')
  assert.equal(screen.pages.at(-1)?.cursor, 'next')
  assert.equal(screen.pages.at(-1)?.windowAt, 'snapshot')
  assert.equal(screen.hasText('加载更多'), false)
  screen.closeGame()
  await screen.press('今天')
  assert.equal(screen.pages.at(-1)?.cursor, undefined)
  assert.ok(screen.hasText('顺大师暂未开放'))
  assert.equal(screen.button('顺一手').props.disabled, true)
})
