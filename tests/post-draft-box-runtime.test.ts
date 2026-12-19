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

test('actual draft-box screen long press, select-all, confirmation, in-flight retention, and stale refresh', async () => {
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
  const data = { protocol: 'v2', writesEnabled: true, rows, legacy: null, nextCursor: null }
  const components = { Text: 'Text', View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView', RefreshControl:'RefreshControl', ActivityIndicator:'Spinner' }
  const mods: Record<string, unknown> = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { ...components, StyleSheet: { create: <T>(value: T) => value },
      AppState: { currentState: 'active', addEventListener: (_: string, cb: (value: string) => void) => { foreground = cb; return { remove() {} } } },
      Alert: { alert: (title: string, message: string, choices: { text: string; onPress?: () => void }[]) => { confirmation = { title, message, choices } } },
    },
    'expo-router': { useRouter: () => ({ push() {} }), useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]) },
    '@/src/api/client': { getUserFacingErrorMessage: (_: unknown, fallback: string) => fallback },
    '@/src/api/post-draft-lifecycle': { listOwnerDrafts: async () => data, deleteOwnerDrafts: (selected: readonly DraftIdentity[]) => {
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
  const button = (label: string) => {
    function text(candidate: unknown): string {
      if (typeof candidate === 'string' || typeof candidate === 'number') return String(candidate)
      if (Array.isArray(candidate)) return candidate.map(text).join('')
      if (candidate && typeof candidate === 'object') return text((candidate as { props?: { children?: unknown } }).props?.children)
      return ''
    }
    return tree.root.findAllByType('Pressable').find(node => text(node.props.children).includes(label))
  }
  assert.match(show(), /处理中，暂不可删除/)
  await renderer.act(() => button('第一篇')?.props.onLongPress?.())
  assert.ok(button('全选'))
  await renderer.act(() => button('全选')?.props.onPress?.())
  await renderer.act(() => button('删除（2）')?.props.onPress?.())
  assert.equal((confirmation as { message?: string } | undefined)?.message, policy.DRAFT_DELETE_CONFIRMATION)
  assert.equal(request, undefined)
  await renderer.act(() => (confirmation as { choices?: { text: string; onPress?: () => void }[] } | undefined)?.choices?.find(choice => choice.text === '删除')?.onPress?.())
  const sent = request as readonly DraftIdentity[] | undefined
  assert.equal(sent?.length, 2)
  assert.equal(sent?.[1].version, 2)
  assert.match(show(), /第一篇/)
  await renderer.act(async () => done(identities.slice(0, 2).map(row => row.id)))
  assert.doesNotMatch(show(), /第一篇|第二篇/)
  assert.match(show(), /处理中示例/)
  await renderer.act(async () => foreground('active'))
  assert.doesNotMatch(show(), /第一篇|第二篇/)
  await renderer.act(() => tree.unmount())
})
