import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import React, { type ComponentType } from 'react'
import Renderer, { act } from 'react-test-renderer'
import ts from 'typescript'
import { apiClient } from '@/src/api/client'
import { directMessagesApi } from '@/src/api/direct-messages'
import { parseDirectPostShare, directThreadPresentation } from '@/src/features/direct-messages/post-share'
import { directMessageReducer, initialDirectMessageState, emptyThread, type ChatMessage, type ConversationThread, type DirectMessageState } from '@/src/features/direct-messages/store'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { profileRouteForUid } from '@/src/lib/user-identity'
import { staticPostCover } from '@/src/lib/post-cover'

const allowed = {
  available: true, postId: 'post123', title: '原创帖子', summary: '帖子摘要',
  authorName: '好友', boardName: 'E院广场',
  imageUrl: '/api/media/post-video/media1234/cover',
  url: 'https://malicious.invalid/ignore-this-url',
}
const denied = { ...allowed, available: false, title: 'private-title', summary: 'private-summary' }
function wire(id: string, postShare: unknown, recalled = false) {
  return { id, type: 'POST_SHARE', content: 'untrusted snapshot', senderId: 'friend', createdAt: '2026-12-30T00:00:00.000Z', recalled, postShare }
}
test('authenticated DM page preserves only server-authorized post previews, including historical messages', async t => {
  const response = { messages: [wire('a', allowed), wire('b', denied), wire('c', null), wire('d', allowed, true)], cursor: '1', beforeCursor: '2', hasOlder: true }
  const get = t.mock.method(apiClient, 'get', async <T>(path: string, options: { authenticated?: boolean }) => {
    assert.match(path, /^\/api\/direct-conversations\/conv\/messages/)
    assert.equal(options.authenticated, true)
    return response as T
  })
  const result = await directMessagesApi.messages('conv', 'cursor')
  assert.equal(get.mock.calls.length, 1)
  assert.equal(result.messages[0].content, '')
  assert.deepEqual(result.messages[0].postShare, {
    available: true, postId: 'post123', title: '原创帖子', summary: '帖子摘要',
    authorName: '好友', boardName: 'E院广场', imageUrl: allowed.imageUrl,
  })
  assert.deepEqual(result.messages[1].postShare, { available: false })
  assert.deepEqual(result.messages[2].postShare, { available: false })
  assert.equal(result.messages[3].postShare, undefined)
  assert.equal(result.messages[3].content, '')
  const after = await directMessagesApi.messagesAfter('conv', 'cursor')
  assert.deepEqual(after.messages, result.messages)

  for (const malformed of [{...allowed, available: 'true'}, {...allowed, postId: '../private'}, {...allowed, postId: 'post%2Fa'}, {...allowed, title: ''}, {}, undefined]) {
    assert.deepEqual(parseDirectPostShare(malformed), { available: false })
  }
})

test('thread presentation never flashes a false empty state; revoked conversation erases cached data', () => {
  let state: DirectMessageState = { ...initialDirectMessageState, accountId: 'user-a' }
  const before = emptyThread()
  assert.equal(directThreadPresentation(before, true), 'loading')
  state = directMessageReducer(state, { type: 'thread/loading', conversationId: 'conv' })
  assert.equal(directThreadPresentation(state.threads.conv, true), 'loading')
  state = directMessageReducer(state, { type: 'thread/loaded', conversationId: 'conv', page: { messages: [], cursor: null, beforeCursor: null, hasOlder: false, peerLastReadAt: null } })
  assert.equal(directThreadPresentation(state.threads.conv, true), 'empty')
  const message: ChatMessage = { ...wire('a', allowed), content: '', postShare: parseDirectPostShare(allowed) }
  state = directMessageReducer(state, { type: 'thread/loaded', conversationId: 'conv', page: { messages: [message], cursor: 'a', beforeCursor: 'a', hasOlder: true, peerLastReadAt: null } })
  state = directMessageReducer(state, { type: 'thread/loading', conversationId: 'conv' })
  assert.equal(directThreadPresentation(state.threads.conv, true), 'messages')
  assert.equal(directThreadPresentation(state.threads.conv, false), 'loading')
  state = directMessageReducer(state, { type: 'thread/error', conversationId: 'conv', message: 'denied', inaccessible: true })
  assert.equal(state.threads.conv.items.length, 0)
  assert.equal(state.threads.conv.cursor, null)
  assert.equal(directThreadPresentation(state.threads.conv, true), 'error')
  state = directMessageReducer(state, { type: 'reset', accountId: 'user-b' })
  assert.deepEqual(state.threads, {})
})

test('actual chat screen renders safe shared cards, opens original native route, retains initial shell and reverses content for first-frame bottom anchor', async t => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const code = ts.transpileModule(readFileSync('app/messages/[conversationId].tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText
  let accountId: string | null = 'user-a'
  let thread: ConversationThread = { ...emptyThread() }
  const calls: unknown[] = []
  const noop = () => {}
  const noPromise = async () => {}
  let refreshGate: () => Promise<void> = noPromise
  const refreshThread = () => refreshGate()
  let listMounts = 0
  const FlatList = React.forwardRef<unknown, { data: ChatMessage[]; inverted: boolean; renderItem: (args: { item: ChatMessage }) => React.ReactNode; ListEmptyComponent: React.ReactNode; ListFooterComponent?: React.ReactNode }>((props, ref) => {
    React.useEffect(() => { listMounts++ }, [])
    React.useImperativeHandle(ref, () => ({ scrollToOffset: (args: unknown) => calls.push(args) }))
    return React.createElement('list', { inverted: props.inverted }, props.data.length ? props.data.map(item => React.createElement(React.Fragment, { key: item.id }, props.renderItem({ item }))) : props.ListEmptyComponent, props.ListFooterComponent)
  })
  FlatList.displayName = 'MockFlatList'
  const modules: Record<string, unknown> = {
    react: React, 'react/jsx-runtime': await import('react/jsx-runtime'),
    'react-native': { FlatList, Text: 'Text', View: 'View', Pressable: 'Pressable', KeyboardAvoidingView: 'KeyboardAvoidingView', TextInput: 'TextInput', RefreshControl: 'RefreshControl', ActivityIndicator: 'ActivityIndicator', Platform: { OS: 'android' }, StyleSheet: { create: (value: unknown) => value, hairlineWidth: 1 } },
    'expo-router': { useFocusEffect: (effect: React.EffectCallback) => React.useEffect(effect, [effect]), useLocalSearchParams: () => ({ conversationId: 'conv', peerName: '好友', peerUid: '7' }), useRouter: () => ({ push: (route: unknown) => calls.push(route), canGoBack: () => true, back: noop }) },
    '@/src/api/client': { apiClient, ApiError: Error, getUserFacingErrorMessage: (error: Error) => error.message },
    '@/src/auth/AuthProvider': { useAuth: () => ({ status: 'authenticated', user: { id: 'user-a', uid: 1, nickname: 'Owner' } }) },
    '@/src/components/Avatar': { Avatar: 'Avatar' },
    '@/src/components/ErrorView': { ErrorView: 'ErrorView' },
    '@/src/components/Screen': { Screen: 'Screen' },
    '@/src/components/ScopedPostCoverImage': { ScopedPostCoverImage: 'ScopedPostCoverImage' },
    '@/src/lib/post-cover': { staticPostCover },
    '@/src/lib/post-detail-navigation': { postDetailRoute },
    '@/src/lib/user-identity': { profileRouteForUid },
    '@/src/features/direct-messages/post-share': { directThreadPresentation },
    '@/src/features/direct-messages/DirectMessageProvider': { useDirectMessages: () => ({
      accountId, conversations: [], threadFor: () => thread, openConversation: noop, closeConversation: noop, ensureThread: noPromise, refreshThread, loadOlder: noPromise, sendMessage: noPromise, retryMessage: noPromise, refreshConversations: noPromise,
    }) },
    '@/src/theme': { useAppTheme: () => ({ colors: { background: '#fff', text: '#111', surface: '#fff', surfaceMuted: '#eee', border: '#ddd', textMuted: '#777', accent: '#0055aa', accentSoft: '#ddeeef', danger: '#800', mediaOverlayText: '#fff' } }) },
  }
  const module = { exports: {} as { default: ComponentType } }
  runInNewContext(code, { module, exports: module.exports, require: (name: string) => modules[name], requestAnimationFrame: (fn: () => void) => fn() })
  const element = () => React.createElement(module.exports.default)
  let tree!: Renderer.ReactTestRenderer
  await act(async () => { tree = Renderer.create(element()) })
  t.after(async () => { await act(async () => tree.unmount()) })
  const find = (kind: string) => tree.root.findAllByType(kind as React.ElementType)
  assert.equal(find('ActivityIndicator').length, 1)
  assert.equal(find('TextInput').length, 1)
  assert.equal(listMounts, 1)
  assert.doesNotMatch(JSON.stringify(tree.toJSON()), /还没有消息/)
  thread = { ...thread, loading: true }
  await act(async () => tree.update(element()))
  assert.equal(listMounts, 1)
  const make = (id: string, preview: unknown, recalled = false): ChatMessage => ({ ...wire(id, preview, recalled), content: '', postShare: parseDirectPostShare(preview) })
  thread = { ...thread, loaded: true, loading: false, items: [make('a', allowed), make('b', denied), make('c', allowed, true)] }
  await act(async () => tree.update(element()))
  assert.equal(listMounts, 1)
  assert.equal(find('list')[0].props.inverted, true)
  const texts = find('Text').map(n => n.children.join('')).join('|')
  assert.match(texts, /原创帖子/)
  assert.match(texts, /帖子摘要/)
  assert.match(texts, /该帖子已不存在或暂不可查看/)
  assert.match(texts, /消息已撤回/)
  assert.ok(texts.indexOf('消息已撤回') < texts.indexOf('原创帖子'), 'newest message is first in inverted list')
  assert.doesNotMatch(texts, /private-title|private-summary|untrusted snapshot/)
  assert.equal(find('ScopedPostCoverImage').length, 1)
  assert.equal(find('ScopedPostCoverImage')[0].props.uri, allowed.imageUrl)
  const button = find('Pressable').find(n => n.props.accessibilityLabel === '查看帖子 原创帖子')
  assert.ok(button)
  await act(async () => button.props.onPress())
  assert.equal(JSON.stringify(calls.at(-1)), JSON.stringify(postDetailRoute('post123')))
  assert.equal(find('Pressable').filter(n => String(n.props.accessibilityLabel).startsWith('查看帖子')).length, 1)
  accountId = 'different-user'
  await act(async () => tree.update(element()))
  assert.equal(find('ScopedPostCoverImage').length, 0)
  assert.doesNotMatch(JSON.stringify(tree.toJSON()), /原创帖子|帖子摘要/)

  // A new entry into a cached thread must await fresh viewer authorization.
  await act(async () => tree.unmount())
  accountId = 'user-a'
  let complete!: () => void
  refreshGate = () => new Promise<void>(resolve => { complete = resolve })
  await act(async () => { tree = Renderer.create(element()) })
  assert.equal(find('ActivityIndicator').length, 1)
  assert.doesNotMatch(JSON.stringify(tree.toJSON()), /原创帖子|帖子摘要/)
  thread = { ...thread, items: [make('a', denied)] }
  await act(async () => complete())
  assert.equal(find('ActivityIndicator').length, 0)
  assert.match(JSON.stringify(tree.toJSON()), /该帖子已不存在或暂不可查看/)
  assert.doesNotMatch(JSON.stringify(tree.toJSON()), /原创帖子|帖子摘要|private-title/)
})
