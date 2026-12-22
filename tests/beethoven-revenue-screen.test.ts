import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import React from 'react'
import ts from 'typescript'
import * as revenue from '../src/features/beethoven/core/revenue'

const require = createRequire(import.meta.url)
type FixtureNode = { props: { children?: unknown; onPress?: () => void; onChangeText?: (value: string) => void }; findAllByType: (type: string) => FixtureNode[] }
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
    return Promise.resolve(report('27', url))
  }
  function report(monthPaid: string, path = '/api/studio/frame-revenue') {
    const query = new URL(path, 'http://127.0.0.1').searchParams
    const productPage = Number(query.get('productPage') || 1)
    return { month: query.get('month') || '2027-01', summary: { cap: '1874.000', remaining: '1838.490',
      effective: '35.510', theoretical: '41.510', excluded: '6.000', progress: 1.895, thisWeekPending: '5.400', lifetimePaid: monthPaid, totalPending: '8.510', carry: '0.300' },
      actual: { monthPaid, monthCommissionPaid: '0', monthSalaryPaid: 27, validWorks: 2, weeklySalaryActive: true, weeklySalaryTierPoints: 27,
        nextPayoutAt: '2027-01-10T16:00:00.000Z', nextTier: { additionalWorks: 1, points: 74 },
        salaryRows: [{ id: 's1', weekStart: '2027-01-03T16:00:00.000Z', eligibleProjectCount: 2, theoreticalPoints: 27,
          paidPoints: 27, excludedPoints: 0, pointLogId: 'synthetic-ledger' },
        { id: 's2', weekStart: '2027-01-10T16:00:00.000Z', eligibleProjectCount: 3, theoreticalPoints: 74,
          paidPoints: 74, excludedPoints: 0, pointLogId: null }] },
      products: [{ id: productPage === 1 ? 'p1' : 'p2', name: productPage === 1 ? '作品甲' : '作品乙', monthExchanges: 2, monthCommission: '5.400', lifetimeCommission: '8.510' }],
      productPage, productPageSize: 30, productCount: 31,
      entries: [{ id: 'e1', name: '示例兑换', earnedAt: '2027-01-02T16:00:00.000Z', effective: '5.400', status: 'PENDING' }],
      count: 31, page: Number(query.get('page') || 1), pageSize: 30,
      settlements: [{ id: 't1', weekStart: '2027-01-03T16:00:00.000Z', status: 'FAILED', sales: 1, effective: '0.300', paid: 0, carryAfter: '0.300' }],
      settlementPage: Number(query.get('settlementPage') || 1), settlementCount: 31 }
  }
  const modules: Record<string, unknown> = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { ActivityIndicator: 'Spinner', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', TextInput: 'TextInput', View: 'View', StyleSheet: { create: <T>(style: T) => style, hairlineWidth: 1 } },
    'expo-router': { useRouter: () => ({ canGoBack: () => true, back: () => undefined }) },
    '@/src/auth/AuthProvider': { useAuth: () => auth },
    '@/src/api/client': { ApiError: MockApiError, apiClient: { get }, getUserFacingErrorMessage: () => 'mock error' },
    '@/src/components/Screen': { Screen: 'Screen' },
    '@/src/features/beethoven/core/revenue': revenue,
    '@/src/theme': { useAppTheme: () => ({ colors: { text: '#111', textMuted: '#555', border: '#bbb', accent: '#07a', surfaceMuted: '#eee', danger: '#a00' } }) },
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
  function text(candidate: unknown): string {
    if (typeof candidate === 'string' || typeof candidate === 'number') return String(candidate)
    if (Array.isArray(candidate)) return candidate.map(text).join('')
    if (candidate && typeof candidate === 'object') return text((candidate as { props?: { children?: unknown } }).props?.children)
    return ''
  }
  const click = (label: string, exact = false) => {
    const button = tree.root.findAllByType('Pressable').find((node) => exact ? text(node.props.children) === label : text(node.props.children).includes(label))
    assert.ok(button?.props.onPress, label)
    button.props.onPress()
  }
  const retry = () => click('重试', true)
  await renderer.act(async () => { retry() })
  assert.match(rendered(), /暂时无法查看收益/)
  await renderer.act(async () => { retry() })
  assert.match(rendered(), /本月已到账收益.*27/)
  assert.match(rendered(), /月度额度.*35\.51.*1874/)
  assert.match(rendered(), /本周预计 · 封顶前.*32\.4/)
  assert.match(rendered(), /本周待发提成/)
  assert.match(rendered(), /未发放/)
  assert.match(rendered(), /等待重试/)
  assert.equal(calls.length, 4)
  assert.ok(calls.every((path) => path === '/api/studio/frame-revenue'))
  await renderer.act(async () => click('收益说明'))
  assert.match(rendered(), /理论收益.*41\.51.*有效收益.*35\.51.*超额未计入.*6/)
  await renderer.act(async () => click('筛选记录'))
  const enterDate = (value: string) => tree.root.findAllByType('TextInput')[0].props.onChangeText?.(value)
  await renderer.act(async () => enterDate('2027-02-01'))
  await renderer.act(async () => click('筛选', true))
  assert.match(rendered(), /请输入所选月份内的有效日期/)
  assert.equal(calls.length, 4)
  await renderer.act(async () => enterDate('2027-01-03'))
  await renderer.act(async () => click('筛选', true))
  assert.equal(calls.at(-1), '/api/studio/frame-revenue?month=2027-01&date=2027-01-03')
  await renderer.act(async () => click('下一页作品'))
  assert.match(rendered(), /作品乙/)
  assert.equal(calls.at(-1), '/api/studio/frame-revenue?month=2027-01&date=2027-01-03&productPage=2')
  await renderer.act(async () => click('作品乙'))
  await renderer.act(async () => click('下一页明细'))
  await renderer.act(async () => click('下一页结算'))
  assert.equal(calls.at(-1), '/api/studio/frame-revenue?month=2027-01&productId=p2&page=2&date=2027-01-03&productPage=2&settlementPage=2')
  await renderer.act(async () => click('清除日期'))
  assert.equal(calls.at(-1), '/api/studio/frame-revenue?month=2027-01&productId=p2&productPage=2&settlementPage=2')
  await renderer.act(async () => tree.unmount())
})
