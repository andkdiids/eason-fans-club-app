import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import React from 'react'
import ts from 'typescript'
import * as policy from '../src/lib/post-draft-lifecycle'
import type { DraftIdentity } from '../src/lib/post-draft-lifecycle'

const require = createRequire(import.meta.url)
type Node = { props: { children?: unknown; onPress?: () => void; onLongPress?: () => void }; findAllByType(type: string): Node[] }
const renderer = require('react-test-renderer') as {
  act: (fn: () => void | Promise<void>) => Promise<void>
  create: (element: React.ReactElement) => { root: Node; toJSON: () => unknown; update: (element: React.ReactElement) => void; unmount: () => void }
}
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

for (const scenario of ['modern', 'legacy', 'legacy-conflict', 'legacy-single'] as const) test(`actual draft-box screen: ${scenario}, select-all, exact confirmation and stale refresh`, async () => {
  const when = '2026-12-19T05:00:00.000Z'
  const identities = [
    { id: 'aa00000000000000000000001', version: 1 }, { id: 'aa00000000000000000000002', version: 2 }, { id: 'aa00000000000000000000003', version: 3 },
  ]
  const rows = identities.map((item, i) => ({ ...item, updatedAt: when, state: i === 2 ? 'SUBMITTING' : 'ACTIVE',
    draft: { ...item, updatedAt: when, boardId: 'b', title: ['第一篇', '第二篇', '处理中示例'][i], content: '正文', imageUrls: [], topicNames: [] } }))
  let foreground!: (value: string) => void
  let done!: (ids: string[]) => void
  let request: readonly DraftIdentity[] | undefined
  let confirmation: { title: string; message: string; choices: { text: string; onPress?: () => void }[] } | undefined
  const legacy = scenario === 'modern' ? null : { id: 'aa00000000000000000000004', version: 4, updatedAt: when,
    boardId: 'b', title: '旧草稿示例', content: '原始正文', imageUrls: [], topicNames: [] }
  const data = { protocol: 'v2', writesEnabled: true, rows, legacy, nextCursor: null }
  const adopted: { id: string; version: number }[] = []
  let deleteCalls = 0
  const components = { Text: 'Text', View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView', RefreshControl:'RefreshControl', ActivityIndicator:'Spinner' }
  const mods: Record<string, unknown> = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { ...components, StyleSheet: { create: <T>(value: T) => value },
      AppState: { currentState: 'active', addEventListener: (_: string, cb: (value: string) => void) => { foreground = cb; return { remove() {} } } },
      Alert: { alert: (title: string, message: string, choices: { text: string; onPress?: () => void }[]) => { confirmation = { title, message, choices } } },
    },
    'expo-router': { useRouter: () => ({ push() {} }), useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]) },
    '@/src/api/client': { getUserFacingErrorMessage: (_: unknown, fallback: string) => fallback },
    '@/src/api/post-draft-lifecycle': { listOwnerDrafts: async () => data,
      adoptOwnerLegacyDraft: async (draft: DraftIdentity) => {
        adopted.push({ id: draft.id, version: draft.version })
        return { id: draft.id, version: draft.version + (scenario === 'legacy-conflict' ? 1 : 0) }
      }, deleteOwnerDrafts: (selected: readonly DraftIdentity[]) => {
      deleteCalls++
      request = selected
      return new Promise<string[]>(resolve => { done = resolve })
    } },
    '@/src/auth/AuthProvider': { useAuth: () => ({ status: 'authenticated', user: { id: 'user1' }, sessionGeneration: 1 }) },
    '@/src/components/Screen': { Screen: 'Screen' }, '@/src/components/EmptyView': { EmptyView: 'EmptyView' },
    '@/src/components/ErrorView': { ErrorView: 'ErrorView' }, '@/src/lib/post-draft-lifecycle': policy,
    '@/src/theme': { useAppTheme: () => ({ colors: { text: '#111', textMuted: '#555', border: '#bbb', surface: '#fff', accent: '#07a', accentSoft: '#eef', danger: '#a00' } }) },
  }
  const output = { exports: {} }
  const js = ts.transpileModule(readFileSync('app/drafts.tsx', 'utf8'),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  runInNewContext(js, { module: output, exports: output.exports, require: (name: string) => {
    if (!(name in mods)) throw new Error('Unexpected mock dependency ' + name)
    return mods[name]
  }, setInterval: () => 1, clearInterval: () => undefined })
  const Screen = (output.exports as { default: React.ComponentType }).default
  let tree!: ReturnType<typeof renderer.create>
  await renderer.act(async () => { tree = renderer.create(React.createElement(Screen)) })
  const show = () => JSON.stringify(tree.toJSON(), (key, value) => key === 'refreshControl' ? undefined : value)
  function text(candidate: unknown): string {
    if (typeof candidate === 'string' || typeof candidate === 'number') return String(candidate)
    if (Array.isArray(candidate)) return candidate.map(text).join('')
    if (candidate && typeof candidate === 'object') return text((candidate as { props?: { children?: unknown } }).props?.children)
    return ''
  }
  const buttons = (label: string) => tree.root.findAllByType('Pressable').filter(node => text(node.props.children).includes(label))
  const button = (label: string) => buttons(label)[0]
  assert.match(show(), /处理中，暂不可删除/)
  const expected = [...(scenario === 'legacy-single' ? [] : identities.slice(0, 2)), ...(legacy ? [{ id: legacy.id, version: legacy.version }] : [])]
  if (scenario === 'legacy-single') {
    // The last single-delete control belongs to the displayed legacy card.
    const singleDelete = buttons('删除').at(-1)
    assert.ok(singleDelete)
    await renderer.act(() => singleDelete.props.onPress?.())
  } else {
    await renderer.act(() => button(legacy ? '旧草稿示例' : '第一篇')?.props.onLongPress?.())
    assert.ok(button('全选'))
    await renderer.act(() => button('全选')?.props.onPress?.())
    assert.ok(button('取消全选'))
    await renderer.act(() => button('取消全选')?.props.onPress?.())
    assert.doesNotMatch(show(), /删除（[23]）/)
    await renderer.act(() => button('全选')?.props.onPress?.())
    await renderer.act(() => button(`删除（${expected.length}）`)?.props.onPress?.())
  }
  assert.equal((confirmation as { message?: string } | undefined)?.message, policy.DRAFT_DELETE_CONFIRMATION)
  assert.equal(request, undefined)
  assert.equal(adopted.length, 0)
  await renderer.act(() => (confirmation as { choices?: { text: string; onPress?: () => void }[] } | undefined)?.choices?.find(choice => choice.text === '删除')?.onPress?.())
  if (legacy) assert.deepEqual(adopted, [{ id: legacy.id, version: legacy.version }])
  else assert.deepEqual(adopted, [])
  if (scenario === 'legacy-conflict') {
    assert.equal(deleteCalls, 0)
    assert.match(show(), /第一篇/)
    assert.match(show(), /第二篇/)
    assert.match(show(), /旧草稿示例/)
    assert.match(show(), /未确认删除/)
  } else {
    assert.equal(deleteCalls, 1)
    const sent = request as readonly DraftIdentity[] | undefined
    assert.deepEqual(JSON.parse(JSON.stringify(sent)), expected)
    assert.match(show(), /第一篇/)
    if (legacy) assert.match(show(), /旧草稿示例/)
    await renderer.act(async () => done(expected.map(row => row.id)))
    const removedNames = scenario === 'legacy-single' ? /旧草稿示例/ : /第一篇|第二篇|旧草稿示例/
    assert.doesNotMatch(show(), removedNames)
    assert.match(show(), /处理中示例/)
    await renderer.act(async () => foreground('active'))
    assert.doesNotMatch(show(), removedNames)
    if (scenario === 'legacy-single') {
      assert.match(show(), /第一篇/)
      assert.match(show(), /第二篇/)
    }
    assert.equal(deleteCalls, 1)
  }
  await renderer.act(() => tree.unmount())
})
