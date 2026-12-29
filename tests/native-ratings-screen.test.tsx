import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import ts from 'typescript'
import * as model from '../src/features/ratings/model'
import type { RatingDetail, RatedWork } from '../src/api/ratings'

const require = createRequire(import.meta.url)
type Node = { props: Record<string, unknown>; findAllByType(type: string): Node[] }
const { create, act } = require('react-test-renderer') as {
  create(element: React.ReactElement): { root: Node; update(element: React.ReactElement): void; unmount(): void }
  act(fn: () => void | Promise<void>): Promise<void>
}
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
type AlertButton = { text: string; onPress?: () => void }
function loadModule(path: string, modules: Record<string, unknown>) {
  const code = ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports: Record<string, unknown> = {}
  runInNewContext(code, { exports, URLSearchParams, require: (id: string) => { assert.ok(id in modules, id); return modules[id] } })
  return exports
}
const work = { id: 'synthetic-song', title: '合成曲目', artist: '合成作者', albumName: '合成专辑', releaseYear: 2026, languageLabel: '粤语', coverUrl: null, fallbackCoverUrl: null }
const unrated: RatingDetail = { target: 'song', work, albumId: 'album', albumName: '合成专辑', stats: { ratingCount: 0, averageScore: 0, reviewCount: 0 }, myRating: null, myReview: null, reviews: [], tracks: [] }
function asyncFixture() {
  let userId = 'a', generation = 1
  let aDetail = unrated
  let aPending: ((v: RatingDetail) => void) | null = null
  let delayA = false
  let alerts: AlertButton[] = []
  const calls: unknown[][] = []
  const routes: string[] = []
  const baseColors = { text: '#171717', textMuted: '#737373', border: '#DDDDDD', surface: '#FFFFFF', background: '#FFFFFF', surfaceMuted: '#F6F6F6', accent: '#2F80C8', accentSoft: '#EEF5FA', danger: '#B33A3A' }
  let revision = 1
  let rankItems: { id: string; targetId: string; position: number; note: string | null; publicCommentCount: number; title: string; artist: string; albumName: string; releaseYear: number; languageLabel: string; coverUrl: null; fallbackCoverUrl: null }[] = [
    { ...work, id: 'entry-first', targetId: work.id, position: 1, note: null, publicCommentCount: 0 },
  ]
  const api = {
    personal: async (target: model.RatingTarget) => {
      calls.push(['personal', userId, target])
      return { id: 'fixture-rank', target, limit: model.rankingLimit(target), revision, items: [...rankItems] }
    },
    options: async (target: model.RatingTarget, query: string, page: number) => {
      calls.push(['options', userId, target, query, page])
      return { items: [{ ...work, id: 'work-add', title: '新增曲目', added: rankItems.some(x => x.targetId === 'work-add') }], page, total: 1, pageSize: 20, hasMore: false }
    },
    add: async (target: model.RatingTarget, targetId: string) => {
      calls.push(['add', userId, target, targetId])
      rankItems = [...rankItems, { ...work, id: 'entry-add', targetId, title: '新增曲目', position: rankItems.length + 1, note: null, publicCommentCount: 0 }]
      revision++
      return { id: 'fixture-rank', target, limit: model.rankingLimit(target), revision, items: [...rankItems] }
    },
    note: async (target: model.RatingTarget, entryId: string, note: string) => {
      calls.push(['note', userId, target, entryId, note])
      rankItems = rankItems.map(x => x.id === entryId ? { ...x, note } : x)
      revision++
      return { id: 'fixture-rank', target, limit: model.rankingLimit(target), revision, items: [...rankItems] }
    },
    reorder: async (ranking: { target: model.RatingTarget; revision: number }, next: typeof rankItems) => {
      calls.push(['order', userId, ranking.revision, next.map(x => x.id)])
      rankItems = next.map((x, index) => ({ ...x, position: index + 1 }))
      revision++
      return { id: 'fixture-rank', target: ranking.target, limit: model.rankingLimit(ranking.target), revision, items: [...rankItems] }
    },
    remove: async (target: model.RatingTarget, entryId: string) => {
      calls.push(['remove', userId, target, entryId])
      rankItems = rankItems.filter(x => x.id !== entryId).map((x, index) => ({ ...x, position: index + 1 }))
      revision++
      return { id: 'fixture-rank', target, limit: model.rankingLimit(target), revision, items: [...rankItems] }
    },

    detail: async (target: model.RatingTarget, id: string, sort: model.RatingSort, viewer: boolean) => {
      calls.push(['detail', userId, target, id, sort, viewer])
      if (delayA && userId === 'a') return await new Promise<RatingDetail>((resolve) => { aPending = resolve })
      return userId === 'a' ? aDetail : { ...unrated, myRating: { id: 'b-rate', score: 6 }, stats: { ratingCount: 2, averageScore: 7.5, reviewCount: 0 } }
    },
    rate: async (target: model.RatingTarget, id: string, score: number, content: string) => {
      calls.push(['rate', userId, target, id, score, content])
      aDetail = { ...unrated, stats: { ratingCount: 1, averageScore: score, reviewCount: 0 }, myRating: { id: 'a-rate', score } }
      return aDetail.myRating
    },
    publicRanking: async (target: model.RatingTarget, lang: model.RatingLanguage, q: string, page: number) => {
      calls.push(['ranking', userId, target, lang, q, page])
      const item: RatedWork = { ...work, ...unrated.stats, target, albumId: 'album', id: target === 'song' ? 'synthetic-song' : 'synthetic-album' }
      return { items: [item], page, total: 33, pageSize: 30, hasMore: page === 1 }
    },
  }
  const router = { push: (path: string) => routes.push(path), back() {}, replace() {}, canGoBack: () => true }
  const modules: Record<string, unknown> = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': {
      ActivityIndicator: 'ActivityIndicator', Image: 'Image', Text: 'Text', Pressable: 'Pressable', TextInput: 'TextInput', View: 'View',
      ScrollView: 'ScrollView', StyleSheet: { create: (value: unknown) => value, hairlineWidth: 1 },
      Alert: { alert: (_title: string, _message: string, buttons: AlertButton[]) => { alerts = buttons } },
    },
    'expo-router': { useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]), useRouter: () => router, useLocalSearchParams: () => ({}) },
    '@/src/components/Screen': { Screen: 'Screen' }, '@/src/components/Avatar': { Avatar: 'Avatar' },
    '@/src/api/client': { apiClient: { getSessionGeneration: () => generation }, getUserFacingErrorMessage: (error: Error) => error.message, ApiError: Error },
    '@/src/lib/media-url': { resolveMediaUrl: () => null }, '@/src/theme': { useAppTheme: () => ({ colors: baseColors, isDark: false }) },
    '@/src/auth/AuthProvider': { useAuth: () => ({ user: { id: userId }, status: 'authenticated', sessionGeneration: generation }) },
    '@/src/api/ratings': { ratingsApi: api }, './model': model,
  }
  const ui = loadModule('src/features/ratings/ui.tsx', modules)
  const component = loadModule('src/features/ratings/RatingPanel.tsx', { ...modules, './ui': ui })
  const personal = loadModule('src/features/ratings/PersonalRankingScreen.tsx', { ...modules, './ui': ui })
  const ScreenModule = loadModule('src/features/ratings/screens.tsx', { ...modules, './ui': ui, './RatingPanel': component, './PersonalRankingScreen': personal })
  const Panel = component.RatingPanel as React.ComponentType<{ target: model.RatingTarget; targetId: string; standalone: boolean }>
  const Chart = ScreenModule.RatingsScreen as React.ComponentType
  return {
    calls, routes,
    chooseDelay: () => { delayA = true },
    resolveA: (value: RatingDetail) => { assert.ok(aPending); aPending(value) },
    switchUser: () => { userId = 'b'; generation += 1 },
    alerts: () => alerts,
    element: () => React.createElement(Panel, { target: 'song', targetId: work.id, standalone: true }),
    chart: () => React.createElement(Chart),
  }
}
const button = (tree: { root: Node }, label: string) => tree.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === label || node.findAllByType('Text').some((t) => t.props.children === label))
const click = async (tree: { root: Node }, label: string) => {
  const node = button(tree, label)
  assert.ok(node, label)
  assert.equal(node.props.disabled ?? false, false, label)
  await act(async () => { (node.props.onPress as () => void)(); await new Promise<void>(resolve => setImmediate(resolve)) })
}
const hasText = (tree: { root: Node }, value: string) => tree.root.findAllByType('Text').some((node) => node.props.children === value)

test('score must be intentionally selected and separately confirmed; server result locks score', async () => {
  const f = asyncFixture()
  let tree!: ReturnType<typeof create>
  await act(() => { tree = create(f.element()) })
  assert.ok(hasText(tree, '暂无评分'))
  assert.equal(button(tree, '提交评分')?.props.disabled, true)
  await click(tree, '9分')
  await click(tree, '提交评分')
  assert.equal(f.calls.filter(c => c[0] === 'rate').length, 0)
  const confirm = f.alerts().find(x => x.text === '确认评分')
  assert.ok(confirm?.onPress)
  await act(() => { confirm.onPress!(); confirm.onPress!() })
  assert.equal(f.calls.filter(c => c[0] === 'rate').length, 1)
  assert.ok(hasText(tree, '我的评分 · 9/10'))
  assert.ok(!button(tree, '提交评分'))
  await act(() => tree.unmount())
})
test('pending actor A private detail and confirmation cannot leak or mutate account B', async () => {
  const f = asyncFixture()
  f.chooseDelay()
  let tree!: ReturnType<typeof create>
  await act(() => { tree = create(f.element()) })
  f.switchUser()
  await act(() => { tree.update(f.element()) })
  assert.ok(hasText(tree, '我的评分 · 6/10'))
  await act(() => f.resolveA({ ...unrated, myRating: { id: 'a-private', score: 10 } }))
  assert.ok(!hasText(tree, '我的评分 · 10/10'))
  assert.ok(hasText(tree, '我的评分 · 6/10'))
  await act(() => tree.unmount())

  const other = asyncFixture()
  await act(() => { tree = create(other.element()) })
  await click(tree, '10分'); await click(tree, '提交评分')
  const confirm = other.alerts().find(b => b.text === '确认评分')
  assert.ok(confirm?.onPress)
  other.switchUser()
  await act(() => tree.update(other.element()))
  await act(() => confirm.onPress!())
  assert.equal(other.calls.filter(c => c[0] === 'rate').length, 0)
  await act(() => tree.unmount())
})
test('actual ratings screen has public/personal and song/album routes, language filters and pagination', async () => {
  const f = asyncFixture()
  let tree!: ReturnType<typeof create>
  await act(async () => { tree = create(f.chart()); await new Promise<void>(resolve => setImmediate(resolve)) })
  assert.ok(f.calls.some(c => c[0] === 'ranking' && c[2] === 'song' && c[3] === 'ALL'))
  await click(tree, '粤语')
  assert.ok(f.calls.some(c => c[0] === 'ranking' && c[3] === 'CANTONESE'))
  await click(tree, '下一页')
  assert.ok(f.calls.some(c => c[0] === 'ranking' && c[5] === 2))
  await click(tree, '查看合成曲目评分')
  assert.equal(f.routes.at(-1), '/ratings/songs/synthetic-song')
  await click(tree, '专辑榜单')
  assert.ok(f.calls.some(c => c[0] === 'ranking' && c[2] === 'album'))
  await click(tree, '查看合成曲目评分')
  assert.equal(f.routes.at(-1), '/ratings/albums/synthetic-album')
  await click(tree, '我的评分')
  assert.equal(f.routes.at(-1), '/ratings/me')
  await click(tree, '个人榜单')
  assert.ok(f.calls.some(c => c[0] === 'personal' && c[2] === 'album'))
  await act(() => tree.unmount())
})

test('actual personal ranking management adds, edits, reorders and deletes through authorized fixture methods', async () => {
  const f = asyncFixture()
  let tree!: ReturnType<typeof create>
  await act(async () => { tree = create(f.chart()); await new Promise<void>(resolve => setImmediate(resolve)) })
  await click(tree, '个人榜单')
  assert.ok(hasText(tree, '1 / 27'))
  await click(tree, '+ 添加作品')
  assert.ok(hasText(tree, '新增曲目'))
  await click(tree, '+ 添加')
  assert.ok(hasText(tree, '2 / 27'))
  assert.ok(f.calls.some(c => c[0] === 'add' && c[3] === 'work-add'))
  await click(tree, '上移新增曲目')
  const order = f.calls.find(c => c[0] === 'order')
  assert.deepEqual(JSON.parse(JSON.stringify(order?.[3])), ['entry-add', 'entry-first'])
  // The first visible item is now the moved entry.
  await click(tree, '备注')
  const input = tree.root.findAllByType('TextInput').find(n => n.props.accessibilityLabel === '榜单备注')
  assert.ok(input)
  await act(() => { (input.props.onChangeText as (value: string) => void)('合成私人备注') })
  await click(tree, '保存备注')
  assert.ok(f.calls.some(c => c[0] === 'note' && c[3] === 'entry-add' && c[4] === '合成私人备注'))
  await click(tree, '移出')
  const confirm = f.alerts().find(b => b.text === '移出')
  assert.ok(confirm?.onPress)
  await act(async () => { confirm.onPress!(); await new Promise<void>(resolve => setImmediate(resolve)) })
  assert.ok(f.calls.some(c => c[0] === 'remove' && c[3] === 'entry-add'))
  assert.ok(hasText(tree, '1 / 27'))
  await act(() => tree.unmount())
})
