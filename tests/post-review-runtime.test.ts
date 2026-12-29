import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import Renderer, { act } from 'react-test-renderer'
import ts from 'typescript'
import * as model from '../src/lib/post-review-queue'
import * as privateMedia from '../src/lib/private-review-media'
import type { AdminReviewItem } from '../src/lib/admin-review'

const source = readFileSync(new URL('../src/components/PostReviewDeck.tsx', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
const post = (id: string): AdminReviewItem => ({ id, sourceType: 'POST', status: 'PENDING', title: id, media: [], body: '', summary: '', category: null, createdAt: '2026-11-29T00:00:00Z', rejectReason: null, author: { name: '作者', uid: 1, avatarUrl: null } })
const rapidReviewIds = Array.from({ length: 10 }, (_, index) => `rapid-${index + 1}`)
const available = ['a', 'b', 'c', ...rapidReviewIds, 'd'].map(post)

test('deck advances before a delayed response, preserves rejection draft and reloads a conflict by original ID', async t => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const submissions: unknown[][] = []
  const detailIds: string[] = []
  const events: string[] = []
  const resolvers: { ok: () => void; fail: (error: unknown) => void }[] = []
  let denied = false
  let appState: ((status: string) => void) | undefined
  let liveItems = available
  const theme = { colors: {} }
  const router = { push: () => {} }
  const modules: Record<string, unknown> = {
    react: React,
    'react-native-gesture-handler': { Gesture: { Native: () => ({}) }, GestureDetector: 'gesture' },
    '@/src/components/InlineReviewHistory': { InlineReviewHistory: 'history' },
    'react/jsx-runtime': await import('react/jsx-runtime'),
    'expo-router': { useRouter: () => router, useFocusEffect: (effect: React.EffectCallback) => React.useEffect(effect, [effect]) },
    'react-native': {
      AppState: { currentState: 'active', addEventListener: (_event: string, listener: (status: string) => void) => { appState = listener; return { remove() {} } } },
      Image: { prefetch: async () => true }, KeyboardAvoidingView: 'keyboard',
      Modal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => visible ? children : null,
      Platform: { OS: 'android' }, Pressable: 'button', ScrollView: 'scroll', StyleSheet: { create: (v: object) => v },
      Text: 'text', TextInput: 'input', View: 'view', useWindowDimensions: () => ({ height: 760 }),
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 16 }) },
    '@/src/api/client': { ApiError: Error, apiClient: { getSessionGeneration: () => 1 } },
    '@/src/api/admin-reviews': { adminReviewsApi: {
      posts: async () => ({ items: liveItems, hasMore: false }),
      detail: async (id: string) => { detailIds.push(id); return post(id) },
      decide: (...args: unknown[]) => new Promise<void>((ok, fail) => { submissions.push(args); resolvers.push({ ok, fail }) }),
    } },
    '@/src/components/PostReviewCard': { PostReviewCard: 'card', postReviewImages: () => [] },
    '@/src/lib/admin-review-events': { publishAdminReviewDecision: ({ sourceId }: { sourceId: string }) => events.push(sourceId) },
    '@/src/lib/post-review-queue': model,
    '@/src/lib/private-review-media': privateMedia,
    '@/src/theme': { useAppTheme: () => theme },
  }
  const module = { exports: {} as { PostReviewDeck: React.ComponentType<{ scope: string; onDenied: () => void; initial: AdminReviewItem; initialActions: React.ReactNode }> } }
  runInNewContext(js, { module, exports: module.exports, require: (name: string) => modules[name] })
  let tree!: Renderer.ReactTestRenderer
  await act(async () => { tree = Renderer.create(React.createElement(module.exports.PostReviewDeck, { scope: 'admin:1', initial: available[0], initialActions: React.createElement('text', {}, '原帖菜单'), onDenied: () => { denied = true } })) })
  t.after(async () => { await act(async () => tree.unmount()) })
  const current = () => tree.root.findAllByType('card' as React.ElementType).find(node => !node.props.exit)!
  const button = (text: string) => tree.root.findAllByType('button' as React.ElementType)
    .find(node => node.findAllByType('text' as React.ElementType).some(label => label.children[0] === text))!
  const approve = () => tree.root.findByProps({ accessibilityLabel: '通过帖子' }).props.onPress()
  assert.equal(tree.root.findAllByProps({ children: '原帖菜单' }).length, 1)
  const original = current()
  const prepared = tree.root.findAllByType('card' as React.ElementType).find(node => node.props.item.id === 'b')!
  assert.equal(prepared.parent?.props.pointerEvents, 'none')
  await act(async () => { original.props.onDecision(original.props.item, 'APPROVE'); approve() })
  assert.deepEqual(submissions, [['a', 'POST', 'APPROVE', '']])
  assert.equal(current().props.item.id, 'b')
  assert.equal(current(), prepared)
  assert.equal(current().parent?.props.pointerEvents, 'auto')
  assert.equal(tree.root.findAllByProps({ children: '原帖菜单' }).length, 0)
  assert.deepEqual(events, [])

  await act(async () => current().props.onDecision(current().props.item, 'REJECT'))
  await act(async () => tree.root.findByType('input' as React.ElementType).props.onChangeText('  原因  '))
  await act(async () => button('取消').props.onPress())
  assert.equal(current().props.item.id, 'b')
  assert.equal(tree.root.findAllByProps({ children: '原帖菜单' }).length, 0)
  await act(async () => current().props.onDecision(current().props.item, 'REJECT'))
  assert.equal(tree.root.findByType('input' as React.ElementType).props.value, '  原因  ')
  await act(async () => button('确认拒绝').props.onPress())
  assert.deepEqual(submissions[1], ['b', 'POST', 'REJECT', '原因'])
  assert.equal(current().props.item.id, 'c')
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 3000)); resolvers[0].ok() })
  assert.deepEqual(events, ['a'])
  await act(async () => resolvers[1].fail({ status: 409 }))
  assert.deepEqual(detailIds, ['b'])
  await act(async () => button('重新处理').props.onPress())
  assert.deepEqual(detailIds, ['b', 'b'])
  await act(async () => approve())
  assert.deepEqual(submissions.at(-1), ['c', 'POST', 'APPROVE', ''])
  for (const id of rapidReviewIds) {
    const visible = current()
    assert.equal(visible.props.item.id, id)
    assert.equal(visible.props.disabled, false)
    assert.equal(visible.parent?.props.pointerEvents, 'auto')
    await act(async () => {
      visible.props.onDecision(visible.props.item, 'APPROVE')
      // A second completion from the outgoing recognizer must not advance the deck.
      visible.props.onDecision(visible.props.item, 'APPROVE')
    })
  }
  assert.equal(current().props.item.id, 'd')
  assert.equal(submissions.length, 4)
  assert.deepEqual(events, ['a'])
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 3000)) })
  for (let index = 2; index < 3 + rapidReviewIds.length; index++) {
    await act(async () => resolvers[index].ok())
  }
  assert.deepEqual(submissions.slice(3).map(([id]) => id), rapidReviewIds)
  assert.deepEqual(events, ['a', 'c', ...rapidReviewIds])
  // Leave one uncertain operation to exercise background and permission recovery.
  await act(async () => approve())
  await act(async () => appState?.('background'))
  assert.equal(current(), undefined)
  liveItems = [{ ...post('d'), media: [{ id: 'live-1', src: 'https://ecfc.fans/api/media/live-photo/asset_12345678/cover', livePhoto: true, videoUrl: '/api/media/live-photo/asset_12345678/video' }] }]
  await act(async () => appState?.('active'))
  assert.equal(current().props.item.id, 'd')
  assert.equal(submissions.length, 4 + rapidReviewIds.length)
  assert.ok(JSON.stringify(tree.toJSON()).includes('上次操作未确认'))
  assert.equal(current().props.reviewable, false)
  await act(async () => current().props.onDecision(current().props.item, 'APPROVE'))
  assert.equal(submissions.length, 4 + rapidReviewIds.length)
  await act(async () => current().props.onMediaReviewed(current().props.item, 'wrong-id'))
  assert.equal(current().props.reviewable, false)
  await act(async () => current().props.onMediaReviewed(current().props.item, 'live-1'))
  assert.equal(current().props.reviewable, true)
  await act(async () => approve())
  assert.deepEqual(submissions.at(-1), ['d', 'POST', 'APPROVE', ''])
  await act(async () => resolvers.at(-1)!.fail({ status: 403 }))
  assert.equal(denied, true)
  assert.equal(current(), undefined)
})

test('request queue limits concurrency, binds immutable operation identities and drops unsent work on access loss', async () => {
  const calls: string[] = []
  const completions: ((err: unknown) => void)[] = []
  const abandoned: number[] = []
  let denied = false
  const queue = model.createPostReviewQueue({
    submit: op => new Promise((_resolve, reject) => { calls.push(op.item.id); completions.push(reject) }),
    lookup: async id => post(id), update: () => {}, denied: () => { denied = true }, abandoned: count => abandoned.push(count),
  })
  const operation = (id: string) => ({ item: post(id), decision: 'APPROVE' as const, reason: '' })
  assert.equal(queue.enqueue(operation('a')), true)
  assert.equal(queue.enqueue(operation('a')), false)
  assert.equal(queue.enqueue(operation('b')), true)
  assert.equal(queue.enqueue(operation('c')), true)
  assert.deepEqual(calls, ['a', 'b'])
  completions[0]({ status: 401 })
  await Promise.resolve()
  assert.equal(denied, true)
  assert.deepEqual(abandoned, [3])
  assert.equal(queue.enqueue(operation('d')), false)
  assert.deepEqual(calls, ['a', 'b'])
  completions[1](Error('offline'))
})

test('image sizing preserves aspect ratio at widths and heights across small and large screens', () => {
  assert.deepEqual(model.reviewImageSize(300, 240, 2), { width: 300, height: 150 })
  assert.deepEqual(model.reviewImageSize(620, 390, 0.5), { width: 195, height: 390 })
  assert.deepEqual(model.reviewImageSize(340, 300, 0.15), { width: 45, height: 300 })
  assert.deepEqual(model.reviewImageSize(340, 300, NaN), { width: 340, height: 272 })
})

test('current photo intrinsic aspect selects the layout and fits the actual visible rectangle', () => {
  const card = { width: 360, height: 550, hasText: true, hasControls: true, allowSplit: true }
  assert.deepEqual(model.reviewPhotoLayout({ ...card, aspect: 2 }), { split: false, image: { width: 360, height: 180 } })
  assert.equal(model.reviewPhotoLayout({ ...card, aspect: 1 }).split, false)
  const portrait = model.reviewPhotoLayout({ ...card, aspect: 0.5 })
  assert.equal(portrait.split, true)
  assert.equal(portrait.image.width / portrait.image.height, 0.5)
  assert.ok(portrait.image.height > 300)
  assert.equal(model.reviewPhotoLayout({ ...card, aspect: undefined }).split, false)
  assert.equal(model.reviewPhotoLayout({ ...card, aspect: 0.5, allowSplit: false }).split, false)
})

test('saturated background queue applies a bound without consuming the next post', () => {
  const queue = model.createPostReviewQueue({
    submit: async () => new Promise<void>(() => {}),
    lookup: async id => post(id),
    update: () => {},
    denied: () => {},
    abandoned: () => {},
  })
  const enqueue = (index: number) => queue.enqueue({ item: post(String(index)), decision: 'APPROVE', reason: '' })
  for (let index = 0; index < model.POST_REVIEW_MAX_PENDING; index++) assert.equal(enqueue(index), true)
  assert.equal(enqueue(model.POST_REVIEW_MAX_PENDING), false)
  queue.stop()
})

test('text-only cards reserve room before measuring and cap long content at the stage height', () => {
  assert.equal(model.reviewTextCardHeight(500, 0), 144)
  assert.equal(model.reviewTextCardHeight(500, 176), 178)
  assert.equal(model.reviewTextCardHeight(500, 900), 492)
})
