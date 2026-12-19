import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import React from 'react'
import ts from 'typescript'
import * as revenue from '../src/features/beethoven/core/revenue'

const require = createRequire(import.meta.url)
type FixtureNode = { props: { children?: unknown; onPress?: () => void }; findAllByType: (type: string) => FixtureNode[] }
const renderer = require('react-test-renderer') as {
  act: (fn: () => void | Promise<void>) => Promise<void>
  create: (element: React.ReactElement) => { root: FixtureNode; toJSON: () => unknown; update: (element: React.ReactElement) => void; unmount: () => void }
}
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

test('native revenue screen uses the authenticated endpoint, forgets stale owner data and recovers after older backend errors', async () => {
  class MockApiError extends Error { constructor(readonly status: number) { super('fixture') } }
  let auth = { status: 'authenticated', authReady: true, user: { id: 'account1' }, sessionGeneration: 1 }
  const calls: string[] = []
  let stale!: (payload: unknown) => void
  const get = (url: string, options: { authenticated?: boolean }) => {
    assert.equal(options.authenticated, true)
    calls.push(url)
    if (calls.length === 1) return new Promise((resolve) => { stale = resolve })
    if (calls.length === 2) return Promise.reject(new MockApiError(401))
    if (calls.length === 3) return Promise.reject(new MockApiError(404))
    return Promise.resolve(report('27'))
  }
  function report(monthPaid: string) {
    return { month: '2027-01', summary: { cap: '1874.000', remaining: '1847.000', thisWeekPending: '5.400', lifetimePaid: monthPaid },
      actual: { monthPaid, monthCommissionPaid: '0', monthSalaryPaid: 27, validWorks: 1, weeklySalaryActive: false, weeklySalaryTierPoints: 27, nextPayoutAt: null },
      products: [], entries: [], count: 0, page: 1, pageSize: 30 }
  }
  const modules: Record<string, unknown> = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { ActivityIndicator: 'Spinner', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: <T>(style: T) => style, hairlineWidth: 1 } },
    'expo-router': { useRouter: () => ({ canGoBack: () => true, back: () => undefined }) },
    '@/src/auth/AuthProvider': { useAuth: () => auth },
    '@/src/api/client': { ApiError: MockApiError, apiClient: { get }, getUserFacingErrorMessage: () => 'mock error' },
    '@/src/components/Screen': { Screen: 'Screen' },
    '@/src/features/beethoven/core/revenue': revenue,
    '@/src/theme': { useAppTheme: () => ({ colors: { text: '#111', textMuted: '#555', border: '#bbb', accent: '#07a' } }) },
  }
  const mod = { exports: {} }
  const code = ts.transpileModule(readFileSync('app/beethoven/revenue.tsx', 'utf8'),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  runInNewContext(code, { module: mod, exports: mod.exports, require: (id: string) => {
    if (!(id in modules)) throw new Error('Unknown fixture dependency ' + id)
    return modules[id]
  } })
  const Screen = (mod.exports as { default: React.ComponentType }).default
  let tree!: ReturnType<typeof renderer.create>
  await renderer.act(async () => { tree = renderer.create(React.createElement(Screen)) })
  auth = { ...auth, user: { id: 'account2' }, sessionGeneration: 2 }
  await renderer.act(async () => { tree.update(React.createElement(Screen)); })
  const rendered = () => JSON.stringify(tree.toJSON())
  assert.match(rendered(), /暂时无法查看收益/)
  await renderer.act(async () => { stale(report('999')) })
  assert.doesNotMatch(rendered(), /999/)
  const retry = () => tree.root.findAllByType('Pressable').find((node) => node.props.children && node.props.onPress && (node.props.children as { props?: { children?: string } }).props?.children === '重试')?.props.onPress?.()
  await renderer.act(async () => { retry() })
  assert.match(rendered(), /暂时无法查看收益/)
  await renderer.act(async () => { retry() })
  assert.match(rendered(), /27.*1874/)
  assert.match(rendered(), /本周待发提成/)
  assert.equal(calls.length, 4)
  assert.ok(calls.every((path) => path === '/api/studio/frame-revenue'))
  await renderer.act(async () => tree.unmount())
})
