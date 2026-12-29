import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {
  ACTIVE_TASK_CODES,
  ACTIVE_TASK_DESTINATIONS,
  ACTIVE_TASK_TOTAL,
  CLICKABLE_TASK_TOTAL,
  EMPTY_SCHEME_ROUTE_COUNT,
  INVALID_ROUTE_COUNT,
  PASSIVE_TASK_TOTAL,
  canNavigateTask,
  createTaskPressHandler,
  dispatchTaskNavigation,
  getMobileTaskRoute,
  isAllowedExternalTaskUrl,
  isAllowedInternalTaskRoute,
  isAllowedTaskTab,
  resolveTaskNavigation,
} from '../src/lib/active-ui'

const root = process.cwd()
const routeFile = (route: string) => {
  const pathname = route.split('?')[0]
  if (pathname === '/') {
    return [path.join(root, 'app/(tabs)/index.tsx'), path.join(root, 'app/index.tsx')].some(existsSync)
  }
  const relative = `app${pathname}`
  return [path.join(root, `${relative}.tsx`), path.join(root, relative, 'index.tsx')].some(existsSync)
}

// Snapshot of the current Server lib/growth-tasks/registry.ts contract.
const serverActionHrefs: Readonly<Record<string, string | null>> = {
  DAILY_CHECKIN: '/checkin',
  DAILY_PRESCRIPTION: '/games/daily-prescription',
  DAILY_GAME: '/games',
  DAILY_COMMENT: '/forum',
  POST_LIKE_ACTIVE: '/forum',
  CONTENT_SHARE_ACTIVE: '/forum',
  PUBLISH_POST_ACTIVE: '/posts/new',
  POST_LIKED: null,
  POST_COLLECTED: null,
  POST_COMMENT_RECEIVED: null,
  COMMENT_LIKED: null,
  SALON_APPROVED: null,
  SALON_LIKED: null,
  SONG_REVIEW_CREATED: null,
  SONG_REVIEW_LIKED: null,
  BEAD_PUBLISHED: null,
  BEAD_LIKED: null,
  LISTEN_DUEL_BRANCH: '/games/guess-song/duel',
  PROFILE_COMPLETE: '/profile?edit=1',
  FIRST_POST: '/posts/new',
  FIRST_COMMENT: '/forum',
  FIRST_RECEIVED_COMMENT: null,
  FIRST_FRIEND: '/friends',
  FIRST_WALL_MESSAGE: '/friends',
  FIRST_EASMUSIC_RATING: '/ratings',
  COMPLETE_TOP27: '/ratings?view=personal&type=songs',
  COMPLETE_TOP10_ALBUM: '/ratings?view=personal&type=albums',
  FIRST_SALON: '/salon/upload',
  FIRST_BEAD_PROJECT: '/studio/beads',
  FIRST_ACTIVITY_REGISTRATION: '/activities',
  FIRST_ACTIVITY_ATTENDANCE: null,
  FIRST_BADGE: '/badges',
  FIRST_BADGE_EQUIP: '/badges',
  FIRST_CONCERT_SEEN: '/music/live/me',
}

test('all current Server task codes and actionHref values resolve to a real safe destination', () => {
  assert.equal(ACTIVE_TASK_TOTAL, 34)
  assert.equal(CLICKABLE_TASK_TOTAL, 22)
  assert.equal(PASSIVE_TASK_TOTAL, 11)
  assert.equal(INVALID_ROUTE_COUNT, 0)
  assert.equal(EMPTY_SCHEME_ROUTE_COUNT, 0)
  assert.deepEqual(Object.keys(serverActionHrefs).sort(), [...ACTIVE_TASK_CODES].sort())
  assert.deepEqual(Object.keys(ACTIVE_TASK_DESTINATIONS).sort(), [...ACTIVE_TASK_CODES].sort())

  for (const code of ACTIVE_TASK_CODES) {
    const actionHref = serverActionHrefs[code]
    const task = { code, actionHref: actionHref ?? undefined }
    const navigation = resolveTaskNavigation(task)
    if (actionHref === null) {
      assert.deepEqual(navigation, { type: 'none', fallback: '该任务暂无可直达页面' }, code)
      assert.equal(canNavigateTask(task), false, code)
      continue
    }
    assert.notEqual(navigation.type, 'none', `${code} should have a curated target`)
    assert.equal(canNavigateTask(task), true, code)
    const clicked: string[] = []
    const tabs: string[] = []
    const opened: string[] = []
    assert.equal(dispatchTaskNavigation(task, {
      push: (href) => clicked.push(href),
      selectTab: (name) => tabs.push(name),
      openExternal: (url) => opened.push(url),
    }), true, `${code} click should dispatch`)
    if (navigation.type === 'internal') {
      assert.equal(isAllowedInternalTaskRoute(navigation.href), true, code)
      assert.equal(routeFile(navigation.href), true, `${code} Expo route exists: ${navigation.href}`)
      assert.equal(getMobileTaskRoute(task), navigation.href)
      assert.deepEqual(clicked, [navigation.href], `${code} click target`)
      assert.deepEqual(tabs, [])
      assert.deepEqual(opened, [])
      assert.doesNotMatch(navigation.href, /undefined|null|^ecfc:\/\//iu)
    } else if (navigation.type === 'tab') {
      assert.equal(isAllowedTaskTab(navigation.name), true, code)
      const tabLayout = readFileSync(path.join(root, 'app/(tabs)/_layout.tsx'), 'utf8')
      assert.ok(tabLayout.includes(`<Tabs.Screen name="${navigation.name}"`), `${code} tab is registered`)
      assert.ok(existsSync(path.join(root, `app/(tabs)/${navigation.name}.tsx`)), `${code} tab screen exists`)
      assert.equal(getMobileTaskRoute(task), undefined)
      assert.deepEqual(clicked, [])
      assert.deepEqual(tabs, [navigation.name], `${code} click target`)
      assert.deepEqual(opened, [])
    } else if (navigation.type === 'external') {
      assert.equal(isAllowedExternalTaskUrl(navigation.url), true, code)
      assert.equal(new URL(navigation.url).hostname, 'ecfc.fans', code)
      assert.equal(getMobileTaskRoute(task), undefined, code)
      assert.deepEqual(clicked, [])
      assert.deepEqual(opened, [navigation.url], `${code} click target`)
    } else {
      assert.fail(`${code} unexpectedly resolved to no navigation`)
    }
  }
})

test('missing, malformed, mismatched and scheme-root Server targets never navigate', () => {
  const invalidTargets = [undefined, null, '', '   ', 'undefined', 'null', 'ecfc:///', 'https://example.com/']
  for (const actionHref of invalidTargets) {
    const task = { code: 'PUBLISH_POST_ACTIVE', actionHref } as never
    assert.equal(resolveTaskNavigation(task).type, 'none', String(actionHref))
    assert.equal(canNavigateTask(task), false, String(actionHref))
  }
  assert.equal(resolveTaskNavigation({ code: 'UNKNOWN_TASK', actionHref: '/posts/new' }).type, 'none')
  assert.equal(resolveTaskNavigation({ code: 'PUBLISH_POST_ACTIVE', actionHref: '/forum' }).type, 'none')
  assert.equal(isAllowedExternalTaskUrl('http://ecfc.fans/posts/new'), false)
  assert.equal(isAllowedExternalTaskUrl('https://ecfc.fans.evil.example/posts/new'), false)
  assert.equal(isAllowedExternalTaskUrl('ecfc:///'), false)
})

test('internal destinations use Expo Router and external HTTPS destinations open in the browser', () => {
  const pushed: string[] = []
  const tabs: string[] = []
  const opened: string[] = []
  const handlers = { push: (href: string) => pushed.push(href), selectTab: (name: string) => tabs.push(name), openExternal: (url: string) => opened.push(url) }

  assert.equal(dispatchTaskNavigation({ code: 'PUBLISH_POST_ACTIVE', actionHref: '/posts/new' }, handlers), true)
  assert.deepEqual(pushed, ['/create-post'])
  assert.deepEqual(tabs, [])
  assert.deepEqual(opened, [])

  assert.equal(dispatchTaskNavigation({ code: 'FIRST_SALON', actionHref: '/salon/upload' }, handlers), true)
  assert.deepEqual(pushed, ['/create-post', '/salon/upload'])
  assert.deepEqual(opened, [])
  assert.equal(dispatchTaskNavigation({ code: 'PUBLISH_POST_ACTIVE', actionHref: 'ecfc:///' }, handlers), false)
  assert.equal(dispatchTaskNavigation({ code: 'POST_LIKED' }, handlers), false)
  assert.deepEqual(pushed, ['/create-post', '/salon/upload'])
  assert.deepEqual(tabs, [])
  assert.deepEqual(opened, [])

  const source = readFileSync(path.join(root, 'src/components/ActiveSyndromeOverlay.tsx'), 'utf8')
  const callbackStart = source.indexOf('const goToTask = useCallback')
  const callbackEnd = source.indexOf('const loadErrorCopy', callbackStart)
  assert.ok(callbackStart >= 0 && callbackEnd > callbackStart)
  const callback = source.slice(callbackStart, callbackEnd)
  assert.ok(callback.indexOf("navigation.type === 'none'") < callback.indexOf('dispatchTaskNavigation('))
  assert.match(callback, /router\.push\(href as never\)/)
  assert.match(callback, /selectTab: \(name\) => .*tabsNavigation[\s\S]*\.jumpTo\(name\)/)
  assert.match(callback, /WebBrowser\.openBrowserAsync\(url\)/)
  assert.match(source, /useNavigation\('\/\(tabs\)'\) as \{ jumpTo: \(name: string\) => void \}/)
  assert.doesNotMatch(callback, /router\.push\([^)]*ecfc:|router\.push\(navigation\.url/)
})

test('rendered forum task press targets dispatch to the registered plaza tab', async () => {
  const React = await import('react')
  const TestRenderer = await import('react-test-renderer')
  type ReactTestRenderer = import('react-test-renderer').ReactTestRenderer
  const { ActiveTaskPressTarget } = await import('../src/components/ActiveTaskPressTarget')
  const { act } = TestRenderer
  const pushed: string[] = []
  const tabs: string[] = []
  const opened: string[] = []
  const handlers = { push: (href: string) => pushed.push(href), selectTab: (name: string) => tabs.push(name), openExternal: (url: string) => opened.push(url) }
  const tasks = [
    { code: 'DAILY_COMMENT', title: '回复帖子', actionHref: '/forum', completed: false },
    { code: 'POST_LIKE_ACTIVE', title: '帖子点赞', actionHref: '/forum', completed: false },
    { code: 'CONTENT_SHARE_ACTIVE', title: '分享帖子', actionHref: '/forum', completed: false },
    { code: 'FIRST_COMMENT', title: '首次回复帖子', actionHref: '/forum', completed: false },
  ] as const
  const trees: ReactTestRenderer[] = []
  for (const task of tasks) {
    const onPress = createTaskPressHandler(task, (selected) => {
      assert.equal(dispatchTaskNavigation(selected, handlers), true, task.code)
    })
    assert.ok(onPress, task.code)
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = TestRenderer.create(React.createElement(ActiveTaskPressTarget, {
        PressableComponent: ({ children, onPress: press, testID }: { children?: React.ReactNode; onPress: () => void; testID: string }) => React.createElement('button', { onClick: press, 'data-testid': testID }, children),
        accessibilityLabel: task.title,
        onPress,
        testID: `active-task-${task.code}`,
      }, task.title))
    })
    trees.push(tree)
    const pressable = tree.root.findByProps({ 'data-testid': `active-task-${task.code}` })
    await act(async () => pressable.props.onClick())
  }
  assert.deepEqual(pushed, [])
  assert.deepEqual(tabs, ['index', 'index', 'index', 'index'])
  assert.deepEqual(opened, [])
  for (const tree of trees) await act(async () => tree.unmount())

  const screen = readFileSync(path.join(root, 'src/components/active/ActiveTodayPanel.tsx'), 'utf8')
  const primitives = readFileSync(path.join(root, 'src/components/active/ActiveTaskPrimitives.tsx'), 'utf8')
  assert.match(screen, /<SectionHeading testID="active-today-heading" title="今天只做一件事" trailing=\{`\$\{overview\.today\.completed\} \/ \$\{overview\.today\.total\}`\}/)
  assert.doesNotMatch(screen, /<SectionHeading title="今"/)
  assert.match(primitives, /sectionTitle: \{ flexShrink: 0,/)
  assert.match(primitives, /sectionTrailing: \{ flexShrink: 0,/)
  assert.doesNotMatch(screen, /testID="active-today-heading"[^>]*numberOfLines=/)

  const notFound = readFileSync(path.join(root, 'app/+not-found.tsx'), 'utf8')
  assert.match(notFound, /暂时无法打开该页面/)
})

test('the 1v1 task is an explicit pressable and every task collection uses the guarded resolver', () => {
  const todayPanel = readFileSync(path.join(root, 'src/components/active/ActiveTodayPanel.tsx'), 'utf8')
  const primitives = readFileSync(path.join(root, 'src/components/active/ActiveTaskPrimitives.tsx'), 'utf8')
  const newLifePanel = readFileSync(path.join(root, 'src/components/active/ActiveNewLifePanel.tsx'), 'utf8')
  assert.match(todayPanel, /testID="active-duel-entry"[\s\S]*onPress=\{\(\) => onTaskPress\?\.\(task\)\}/)
  assert.match(primitives, /onPress=\{onTaskPress \? createTaskPressHandler\(first, onTaskPress\) : undefined\}/)
  assert.match(primitives, /onPress=\{onTaskPress \? createTaskPressHandler\(second, onTaskPress\) : undefined\}/)
  assert.match(newLifePanel, /createTaskPressHandler\(task, onTaskPress\)/)
  assert.match(todayPanel, /active-passive-section/)
  assert.match(newLifePanel, /active-new-life-section/)
})
