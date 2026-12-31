import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import React from 'react'
import ts from 'typescript'
import * as rules from '../src/lib/password-packet'
import { darkColors, lightColors } from '../src/theme/colors'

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
async function renderPacket(options: {
  dark?: boolean
  status?: string
  remaining?: number
  history?: rules.Receipt[]
  detailRecords?: rules.Claim[]
  showClaims?: boolean
} = {}) {
  let account = 'a',
    mode = 'fail',
    attempts = 0,
    openings = 0
  let historyFetches = 0
  const calls: string[] = [],
    keys = new Map<string, string>()
  const packet = {
    id: 'p',
    name: '隔离红包',
    theme: 'WINE',
    startsAt: '2026-01-01',
    status: options.status ?? 'ACTIVE',
    remaining: options.remaining ?? 3,
    recipients: 0,
    perUser: 1,
    mine: [] as (typeof receipt)[],
  }
  const apiClient = {
    getSessionGeneration: () => account,
    get: async (path: string) => path.includes('receiptId=')
      ? { ...packet, records: options.detailRecords ?? [], showClaims: options.showClaims ?? true }
      : (historyFetches++, { records: options.history ?? [] }),
    post: async (path: string, b: { action: string; password: string; requestKey?: string }) => {
      assert.equal(path, rules.endpoint)
      calls.push(b.action)
      if (b.password !== '测试') throw new Error('口令错误')
      if (b.action === 'LOOKUP') return { ...packet }
      if (b.action === 'DETAILS') return { ...packet, records: options.detailRecords ?? [], showClaims: options.showClaims ?? true }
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
    '@/src/auth/AuthProvider': { useAuth: () => ({ user: { id: account, uid: account === 'a' ? 111 : 222 } }) },
    '@/src/api/client': { apiClient, ApiError: Error, getUserFacingErrorMessage: (e: Error) => e.message },
    '@/src/components/Avatar': { Avatar: 'Avatar' },
    '@/src/lib/media-url': { resolveMediaUrl: () => null },
    '@/src/theme': { useAppTheme: () => ({ colors: options.dark ? darkColors : lightColors, isDark: options.dark === true }) },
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
    historyFetches: () => historyFetches,
    historyRows: () => tree.root.findAllByType('Pressable').filter((n) => n.props.testID === 'packet-history-row'),
    openHistoryRow: (index: number) => act(() => {
      const row = tree.root.findAllByType('Pressable').filter((n) => n.props.testID === 'packet-history-row')[index]
      assert.ok(row && !row.props.disabled)
      ;(row.props.onPress as () => void)()
    }),
    avatars: () => tree.root.findAllByType('Avatar'),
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

test('compact history preserves confirmed rewards and never opens unconfirmed receipts, in both themes', async () => {
  const combo: rules.Receipt = {
    ...receipt, id: 'combo', packet: { name: '特别红包' }, pointsAmount: 127,
    reward: {
      type: rules.combined, groupName: '手气', lucky: true, pointsAmount: 127,
      bonuses: [{ kind: 'BADGE', status: 'GRANTED', id: 'badge-1', name: '纪念勋章' }],
    },
  }
  const waiting: rules.Receipt = {
    ...receipt, id: 'waiting', packet: { name: '确认中的红包' }, status: 'CONFIRMING',
  }
  for (const dark of [false, true]) {
    const h = await renderPacket({ dark, history: [combo, waiting] })
    assert.equal(h.historyRows().length, 0)
    assert.equal(h.historyFetches(), 0)
    assert.equal((h.button('我的领取记录')?.props.accessibilityState as {expanded:boolean}).expanded,false)
    await h.click('我的领取记录')
    assert.equal(h.historyFetches(), 1)
    assert.equal((h.button('我的领取记录')?.props.accessibilityState as {expanded:boolean}).expanded,true)
    const rows = h.historyRows()
    assert.equal(rows.length, 2)
    assert.equal(rows[0].props.disabled, false)
    assert.equal(rows[1].props.disabled, true)
    const resolvedStyle = (rows[0].props.style as (arg: { pressed: boolean }) => Record<string, unknown>[])({ pressed: false })
    assert.equal(resolvedStyle[0].flexDirection, 'row')
    assert.ok(Number(resolvedStyle[0].minHeight) <= 64)
    assert.ok(h.text('特别红包'))
    assert.ok(h.text('挂号费 +127\n纪念勋章 ×1'))
    assert.ok(h.text('手气王'))
    assert.ok(h.text('到账确认中'))
    assert.ok(!h.text('挂号费 +77')) // not confirmed, never falsely present a reward
    assert.deepEqual(h.calls, []) // no claim or lookup while merely rendering history
    await h.click('我的领取记录')
    assert.equal(h.historyRows().length, 0)
    assert.equal(h.historyFetches(),1)
    await h.close()
  }
})

test('sold out, expired and not-yet-open previews retain explicit non-claim states', async () => {
  for (const [status, remaining, label] of [
    ['SOLD_OUT', 0, '已抢光'],
    ['ENDED', 3, '已结束'],
    ['SCHEDULED', 3, '待开启'],
    ['CANCELLED', 3, '已取消'],
    ['ACTIVE', 0, '已抢光'],
  ] as const) {
    const h = await renderPacket({ status, remaining })
    await h.submitNative('测试')
    assert.ok(h.text(label), label)
    assert.ok(!h.button('开红包'))
    assert.deepEqual(h.calls, ['LOOKUP'])
    assert.ok(h.button('红包详情'))
    assert.ok(h.button('返回输入口令'))
    await h.close()
  }
})

test('details show only server-public records; avatar frame links only the confirmed self UID', async () => {
  const self: rules.Claim = { slot: 1, nickname: '本人', pointsAmount: 77, createdAt: receipt.createdAt, isSelf: true }
  const other: rules.Claim = { slot: 2, nickname: '另一个院友', pointsAmount: 10, createdAt: receipt.createdAt }
  const h = await renderPacket({ history: [{ ...receipt, packet: { name: '已领红包' } }], detailRecords: [self, other] })
  await h.click('我的领取记录')
  await h.openHistoryRow(0)
  assert.ok(h.text('本人'))
  assert.ok(h.text('另一个院友'))
  assert.deepEqual(h.avatars().map((a) => a.props.uid), [111, undefined])
  assert.deepEqual(h.calls, [])
  await h.click('关闭详情')
  assert.equal(h.historyRows().length, 1)
  await h.close()

  const closed = await renderPacket({ showClaims: false, detailRecords: [self, other] })
  await closed.submitNative('测试')
  await closed.click('红包详情')
  assert.ok(closed.text('本次活动不公开领取名单'))
  assert.equal(closed.avatars().length, 0)
  assert.ok(!closed.text('另一个院友'))
  assert.deepEqual(closed.calls, ['LOOKUP', 'DETAILS'])
  await closed.close()
})