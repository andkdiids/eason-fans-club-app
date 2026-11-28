import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import Renderer, { act } from 'react-test-renderer'
import ts from 'typescript'

const source = readFileSync(new URL('../app/admin/reviews/[id].tsx', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
class ApiError extends Error {
  constructor(readonly status: number) { super('请求失败') }
}

test('rendered review detail guards concurrent approvals, recovers from errors and clears forbidden data', async t => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const first = { id: 'a', sourceType: 'POST', status: 'PENDING', author: { name: '作者' }, body: '真实正文', media: [] }
  const second = { ...first, id: 'b' }
  const detailIds: string[] = []
  const submitted: unknown[][] = []
  const events: unknown[] = []
  let decide = () => Promise.resolve()
  const card = 'card'
  const theme = { colors: {} }
  const imports: Record<string, unknown> = {
    react: React,
    'react/jsx-runtime': await import('react/jsx-runtime'),
    'expo-router': { useRouter: () => router, useLocalSearchParams: () => ({ id: 'a', sourceType: 'POST' }) },
    'react-native': {
      ActivityIndicator: 'spinner', Alert: { alert: () => assert.fail('Approval must not confirm') },
      Image: 'image', Modal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => visible ? children : null,
      Platform: { OS: 'android' }, Pressable: 'button', ScrollView: 'scroll', StyleSheet: { create: (v: object) => v },
      Text: 'text', TextInput: 'input', ToastAndroid: { show: () => {} }, View: 'view',
    },
    '@/src/api/admin-reviews': { adminReviewsApi: {
      detail: async (id: string) => { detailIds.push(id); return id === 'a' ? first : second },
      list: async () => ({ items: [second] }),
      decide: (...args: unknown[]) => { submitted.push(args); return decide() },
    } },
    '@/src/api/client': { ApiError, getUserFacingErrorMessage: (e: Error) => e.message },
    '@/src/components/PostReviewCard': { PostReviewCard: card },
    '@/src/components/Screen': { Screen: 'screen' },
    '@/src/components/useNativeAdminAccess': { useNativeAdminAccess: () => 'allowed' },
    '@/src/lib/admin-review-events': { publishAdminReviewDecision: (event: unknown) => events.push(event) },
    '@/src/theme': { useAppTheme: () => theme },
  }
  const router = { canGoBack: () => false, replace: () => assert.fail('Keep reviewing next post') }
  const module = { exports: {} as { default: React.ComponentType } }
  runInNewContext(js, { module, exports: module.exports, require: (name: string) => imports[name] })
  let tree!: Renderer.ReactTestRenderer
  await act(async () => { tree = Renderer.create(React.createElement(module.exports.default)) })
  t.after(async () => { await act(async () => tree.unmount()) })
  const current = () => tree.root.findByType(card as React.ElementType)
  const approve = () => tree.root.findByProps({ accessibilityLabel: '通过帖子' }).props.onPress()

  let fail!: (cause: Error) => void
  decide = () => new Promise<void>((_resolve, reject) => { fail = reject })
  await act(async () => { approve(); approve() })
  assert.deepEqual(submitted, [['a', 'POST', 'APPROVE', '']])
  await act(async () => fail(new ApiError(500)))
  assert.equal(current().props.item.id, 'a')
  assert.equal(current().props.disabled, false)
  assert.ok(JSON.stringify(tree.toJSON()).includes('请求失败'))

  decide = () => Promise.resolve()
  await act(async () => current().props.onDecision('APPROVE'))
  assert.equal(current().props.exit, 'APPROVE')
  assert.equal(events.length, 1)
  await act(async () => current().props.onExited())
  assert.equal(current().props.item.id, 'b')

  await act(async () => current().props.onDecision('REJECT'))
  assert.equal(submitted.length, 2)
  const input = tree.root.findByType('input' as React.ElementType)
  await act(async () => input.props.onChangeText('  拒绝原因  '))
  const confirm = tree.root.findAllByType('button' as React.ElementType)
    .find(node => node.findByType('text' as React.ElementType).children[0] === '确认拒绝')
  assert.ok(confirm)
  decide = () => Promise.reject(new ApiError(409))
  await act(async () => confirm.props.onPress())
  assert.deepEqual(submitted.at(-1), ['b', 'POST', 'REJECT', '拒绝原因'])
  assert.deepEqual(detailIds, ['a', 'b'])

  decide = () => Promise.reject(new ApiError(403))
  await act(async () => approve())
  assert.equal(tree.root.findAllByType(card as React.ElementType).length, 0)
  assert.equal(JSON.stringify(tree.toJSON()).includes('真实正文'), false)
})
