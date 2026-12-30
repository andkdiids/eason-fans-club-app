import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import ts from 'typescript'

const require = createRequire(import.meta.url)
type Node = { type: unknown; props: Record<string, unknown>; children: (Node | string)[]; findAllByType(type: string): Node[]; findAll(fn: (node: Node) => boolean): Node[] }
const { create, act } = require('react-test-renderer') as {
  create(element: React.ReactElement): { root: Node; unmount(): void }
  act(fn: () => void | Promise<void>): Promise<void>
}
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const source = readFileSync('app/create-post.tsx', 'utf8')
const styles = new Proxy({}, { get: (_target, key) => String(key) })
function visibleText(node: Node | string): string {
  return typeof node === 'string' ? node : node.children.map(visibleText).join('')
}
function composerFixture() {
  const start = source.indexOf('  const hasTextCard =')
  const end = source.indexOf('      <Modal visible={scheduleTimePickerVisible}', start)
  assert.ok(start > 0 && end > start)
  const expiry = source.slice(source.indexOf('const EXPIRY_CHOICES ='), source.indexOf('\n', source.indexOf('const EXPIRY_CHOICES =')))
  const raw = expiry + '\nfunction Fixture({publishBlockedTest = false, submitPending = false}) {\n' +
    'const [title,setTitle] = useState("初始标题"), [richContent,setRichContent]=useState({type:"doc",content:[]}), [publishSettingsOpen,setPublishSettingsOpen]=useState(false), [publishMode,setPublishMode]=useState("IMMEDIATE"), [scheduledLocal,setScheduledLocal]=useState(""), [expiryType,setExpiryType]=useState(null), [boardId,setBoardId]=useState("general"); const publishing=false, saving=publishBlockedTest,draftBlocked=false;\n' +
    source.slice(start, end) + '</Screen>)}\nexports.Fixture=Fixture;'
  const js = ts.transpileModule(raw, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } }).outputText
  const calls: string[] = []
  const attachments = [{ id: 'live-1', name: 'photo.heic', uri: 'mock-cover', live: { assetId: 'asset-1' }, state: 'uploaded' }, {id:'video-qa',uri:'',name:'video.mp4',video:{assetId:'fixture',processing:'READY'},state:'uploaded'}]
  const fake = Object.fromEntries(['Screen', 'View', 'Pressable', 'Text', 'ScrollView', 'KeyboardAvoidingView', 'Image', 'TextInput', 'PostRichTextEditor', 'ActivityIndicator'].map(name => [name, name]))
  const exports: { Fixture?: React.ComponentType<{ publishBlockedTest?: boolean; submitPending?: boolean }> } = {}
  runInNewContext(js, {
    ...fake,
    exports, require: (id: string) => { assert.equal(id, 'react/jsx-runtime'); return require(id) },
    styles, useState: React.useState,
    theme: { colors: { text: '#222', textMuted: '#666', border: '#ccc', accent: '#268', accentSoft: '#def', surface: '#fff', surfaceMuted: '#ddd' } },
    MAX_IMAGES: 9, videoLimit:3, videoScope:{current:false},videoOrder:{current:false},attachments,
    errorMessage: null, notice: null, hasDraftContent: true, editPostId: undefined,
    requestBack() {}, router: { push: (path: string) => calls.push(path) },
    publish: () => calls.push('publish'), saveDraft: () => calls.push('save'),
    pickImages: () => calls.push('pick'), pickRichImage() {}, removeImage: (id: string) => calls.push(id),
    retryUpload() {}, setTextCardText() {}, setTextCardEditorOpen() {}, textCardText: '',
    apiClient: { getProtectedMediaHeaders: () => ({}), getAccessToken: () => null }, livePhotoId: () => null, resolveMediaUrl: (uri: string) => uri,
    boards: [{ id: 'general', name: '吹水' }, { id: 'concert', name: '演唱会' }],
    checkingAnnouncementPermission: false, announcementPermissionError: null, retryAnnouncementPermission() {},
    canScheduleNextDay: false, getPostScheduleDateChoices: () => [{ value: '2026-12-30', label: '今天' }],
    updatePostScheduleDate() {}, openScheduleTimePicker() {}, defaultPostScheduleLocal: () => '2026-12-30T20:00', Platform: { OS: 'android' },
  })
  assert.ok(exports.Fixture)
  return { Fixture: exports.Fixture, calls }
}

test('composer actual render has a persistent header publish action and media first; collapsed options remain selected after typing and reopening', async () => {
  const { Fixture, calls } = composerFixture()
  let view!: ReturnType<typeof create>
  await act(() => { view = create(React.createElement(Fixture)) })
  const find = (id: string) => view.root.findAll(node => node.props.testID === id)[0]
  const press = async (label: string) => {
    const node = view.root.findAllByType('Pressable').find(node => visibleText(node) === label)
    assert.ok(node, label)
    await act(() => { (node.props.onPress as () => void)() })
  }
  assert.ok(find('native-composer-publish'))
  assert.ok(find('native-composer-video'))
  assert.equal(find('native-composer-video').findAllByType('Image').length,0)
  const nativeScroll = view.root.findAllByType('ScrollView')[0]
  assert.equal(nativeScroll.findAll(node => node.props.testID === 'native-composer-publish').length, 0)
  const scrollNodes = nativeScroll.findAll(node => ['native-composer-media-strip', 'native-composer-title'].includes(String(node.props.testID)))
  assert.deepEqual(scrollNodes.map(node => node.props.testID), ['native-composer-media-strip','native-composer-title'])
  assert.equal(find('native-composer-publish-options'), undefined)
  await act(() => { (find('native-composer-title').props.onChangeText as (text: string) => void)('用户新标题') })
  await act(() => { (find('native-composer-publish-settings').props.onPress as () => void)() })
  await press('定时发布')
  await press('3 天')
  await act(() => { (find('native-composer-publish-settings').props.onPress as () => void)() })
  assert.match(visibleText(find('native-composer-publish-settings')), /2026-12-30 20:00.*3 天/)
  assert.equal(find('native-composer-title').props.value, '用户新标题')
  assert.equal(find('native-composer-publish').props.accessibilityLabel, '提交定时发布')
  await act(() => { (find('native-composer-publish-settings').props.onPress as () => void)() })
  assert.ok(view.root.findAllByType('Pressable').some(node => visibleText(node) === '3 天' && (node.props.accessibilityState as { selected?: boolean })?.selected))
  await act(() => { (find('native-composer-publish').props.onPress as () => void)() })
  assert.deepEqual(calls, ['publish'])
  await act(() => view.unmount())
})

test('saving disables header publish, ambiguous submission locks editing but allows result confirmation', async () => {
  const { Fixture } = composerFixture()
  let saving!: ReturnType<typeof create>, pending!: ReturnType<typeof create>
  await act(() => { saving = create(React.createElement(Fixture, { publishBlockedTest: true })); pending = create(React.createElement(Fixture, { submitPending: true })) })
  const button = (view: ReturnType<typeof create>, id: string) => view.root.findAll(node => node.props.testID === id)[0]
  assert.equal(button(saving!, 'native-composer-publish').props.disabled, true)
  assert.equal(button(pending!, 'native-composer-publish').props.disabled, false)
  assert.equal(button(pending!, 'native-composer-publish').props.accessibilityLabel, '确认发布结果')
  assert.equal(button(pending!, 'native-composer-title').props.editable, false)
  await act(() => { saving.unmount(); pending.unmount() })
})

test('all create/edit/retry permission checks request legal server pagination rather than limit 1', () => {
  // Formal Web lib/forum-discovery.ts permits page sizes >= 8. The route returns 400 for limit 1.
  assert.match(source, /ANNOUNCEMENT_PERMISSION_QUERY = \{ mode: 'latest', limit: 8, includeTopics: false \}/)
  assert.equal((source.match(/forumApi\.discover\(ANNOUNCEMENT_PERMISSION_QUERY\)/g) || []).length, 3)
  assert.doesNotMatch(source, /forumApi\.discover\(\{ mode: 'latest', limit: 1 \}\)/)
})
