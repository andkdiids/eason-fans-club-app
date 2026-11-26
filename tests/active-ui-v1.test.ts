import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  getActiveQuickAccessItems,
  classifyActiveLoadError,
  getActiveLoadErrorCopy,
  getDailyDuelTask,
  getMobileTaskRoute,
  getNextWeeklyMilestone,
  getPendingNewLifeClaims,
  isNewLifeComplete,
  splitTodayTasks,
} from '@/src/lib/active-ui'
import { parseActiveSyndromeOverview } from '@/src/lib/active-syndrome'
import type { ActiveSyndromeOverview, ActiveSyndromeTask } from '@/src/types/activeSyndrome'

const read = (path: string) => readFileSync(path, 'utf8')

function task(code: string, completed = false, extra: Partial<ActiveSyndromeTask> = {}): ActiveSyndromeTask {
  return { code, title: code, completed, ...extra }
}

function overview(options: {
  today?: readonly ActiveSyndromeTask[]
  completedDays?: number
  passive?: readonly ActiveSyndromeTask[]
  newLife?: readonly ActiveSyndromeTask[]
  newLifeTotal?: number
} = {}): ActiveSyndromeOverview {
  const today = options.today || []
  const newLife = options.newLife || []
  return parseActiveSyndromeOverview({
    timezone: 'Asia/Shanghai',
    taskSystemLaunchAt: '2026-09-07T16:00:00.000Z',
    points: 88,
    todayEarned: 0,
    today: {
      dateKey: '2026-09-24',
      total: today.length,
      completed: today.filter((item) => item.completed).length,
      complete: today.length > 0 && today.every((item) => item.completed),
      items: today,
    },
    passive: { dateKey: '2026-09-24', weekKey: '2026-09-21', items: options.passive || [] },
    week: {
      weekKey: '2026-09-21',
      completedDays: options.completedDays || 0,
      totalDays: 7,
      milestones: [
        { days: 3, reward: 27, claimable: false, claimed: false },
        { days: 5, reward: 50, claimable: false, claimed: false },
        { days: 7, reward: 74, claimable: false, claimed: false },
      ],
    },
    newLife: {
      total: options.newLifeTotal ?? 16,
      completedCount: newLife.filter((item) => item.completed).length,
      items: newLife,
    },
    rewardRules: [],
  })
}

test('Active UI remains the existing focused bottom-tab screen, not a modal or floating launcher', () => {
  const component = read('src/components/ActiveSyndromeOverlay.tsx')
  const route = read('app/(tabs)/active-syndrome.tsx')
  const tabs = read('app/(tabs)/_layout.tsx')
  assert.match(route, /ActiveSyndromeScreen as default/)
  assert.match(tabs, /<Tabs\.Screen name="active-syndrome"/)
  assert.match(component, /useFocusEffect/)
  assert.match(component, /dataSource\.getOverview\(\)/)
  assert.doesNotMatch(component, /<Modal|floatingButton|打开活跃症/)
})

test('four equal quick actions are returned while New Life remains incomplete', () => {
  const items = getActiveQuickAccessItems(overview())
  assert.deepEqual(items.map((item) => item.key), ['chat', 'friends', 'today', 'new-life'])
  assert.equal(items.find((item) => item.key === 'today')?.label, '今天只做一件事')
  const component = read('src/components/active/ActiveTabsHeader.tsx')
  assert.match(component, /tabs: \{ flexDirection: 'row', alignItems: 'stretch'/)
  assert.match(component, /tabAction: \{ flex: 1, minWidth: 0, minHeight: 60/)
  assert.match(component, /tabLabel: \{ fontSize: 11, lineHeight: 14, minHeight: 28/)
  assert.doesNotMatch(component, /quickSlot|borderLeftWidth/)
  assert.match(component, /testID=\{`active-tab-\$\{item\.key\}`\}/)
  const screen = read('src/components/ActiveSyndromeOverlay.tsx')
  assert.match(screen, /<ActiveTabsHeader activeTab=\{activeTab\}/)
})

test('Active load only says the session expired when auth state confirms it', () => {
  const unauthorized = { status: 401, code: 'UNAUTHENTICATED', message: '请先登录' }
  assert.equal(classifyActiveLoadError(unauthorized), 'AUTH_ERROR')
  assert.equal(getActiveLoadErrorCopy(unauthorized, 'authenticated', true), '暂时没加载出来')
  assert.equal(getActiveLoadErrorCopy(unauthorized, 'unauthenticated', false), '登录状态已失效')
  assert.equal(classifyActiveLoadError({ status: 503 }), 'SERVER_ERROR')
  assert.equal(getActiveLoadErrorCopy({ status: 503 }, 'authenticated', true), '暂时没加载出来')
  assert.equal(classifyActiveLoadError({ status: 0, code: 'NETWORK_ERROR' }), 'NETWORK_ERROR')
  assert.equal(getActiveLoadErrorCopy({ status: 0, code: 'NETWORK_ERROR' }, 'authenticated', true), '暂时没加载出来')
  assert.equal(classifyActiveLoadError({ status: 502, code: 'PARSE_ERROR' }), 'PARSE_ERROR')
})

test('New Life quick action disappears when all one-time tasks are done and remaining claims stay accessible', () => {
  const tasks = Array.from({ length: 16 }, (_, index) => task(`NEW_${index}`, true, { claimed: index > 1 }))
  const value = overview({ newLife: tasks, newLifeTotal: 16 })
  assert.equal(isNewLifeComplete(value), true)
  assert.deepEqual(getActiveQuickAccessItems(value).map((item) => item.key), ['chat', 'friends', 'today'])
  assert.equal(getPendingNewLifeClaims(value).length, 2)
  const component = read('src/components/active/ActiveNewLifePanel.tsx')
  assert.match(component, /testID="active-pending-claims"/)
  assert.match(component, /task\.completed && task\.claimed === false/)
})

test('Friends tab selects the in-pager contacts panel while the Contacts route remains available', () => {
  assert.equal(getActiveQuickAccessItems(overview()).some((item) => item.key === ('contacts' as never)), false)
  const header = read('src/components/active/ActiveTabsHeader.tsx')
  assert.match(header, /key: 'friends'/)
  assert.equal(existsSync('app/contacts.tsx'), true)
  const contacts = read('app/contacts.tsx')
  assert.match(contacts, /<ActiveContactsPanel active shareText=\{shareText\}/)
})

test('Chat tab shows the native message list inside the pager instead of remaining a placeholder', () => {
  const item = getActiveQuickAccessItems(overview()).find((candidate) => candidate.key === 'chat')
  assert.equal(item?.unavailable, undefined)
  assert.equal(item?.label, '私信')
  const screen = read('src/components/ActiveSyndromeOverlay.tsx')
  assert.match(screen, /<ActiveMessagesPanel active=\{activeTab === 'chat'\} \/>/)
  assert.match(read('src/components/active/ActiveMessagesPanel.tsx'), /directMessagesApi\.list\(\)/)
})

test('Today keeps server tasks in order but separates unfinished items before completed items', () => {
  const tasks = [task('done-a', true), task('todo-a'), task('done-b', true), task('todo-b')]
  const split = splitTodayTasks(tasks)
  assert.deepEqual(split.unfinished.map((item) => item.code), ['todo-a', 'todo-b'])
  assert.deepEqual(split.completed.map((item) => item.code), ['done-a', 'done-b'])
  const component = read('src/components/active/ActiveTodayPanel.tsx')
  assert.match(component, /TaskGrid tasks=\{unfinished\} onTaskPress=\{onTaskPress\}/)
  assert.match(component, /已完成 \$\{completed\.length\} 项/)
  assert.match(component, /TaskGrid tasks=\{completed\} completed/)
  assert.match(read('src/components/active/ActiveTaskPrimitives.tsx'), /taskGridRow: \{ minHeight: 44, flexDirection: 'row'/)
})

test('Weekly display uses server completed-days and the next server milestone without a claim action', () => {
  assert.equal(getNextWeeklyMilestone(overview({ completedDays: 2 }))?.days, 3)
  assert.equal(getNextWeeklyMilestone(overview({ completedDays: 3 }))?.days, 5)
  assert.equal(getNextWeeklyMilestone(overview({ completedDays: 7 })), null)
  const component = read('src/components/active/ActiveTodayPanel.tsx')
  assert.match(component, /overview\.week\.completedDays/)
  assert.match(component, /weeklyMilestone\.days/)
  assert.match(component, /再完成 \$\{Math\.max\(0, weeklyMilestone\.days - overview\.week\.completedDays\)\} 天 · \+\$\{weeklyMilestone\.reward\}/)
  assert.doesNotMatch(component, /自动发放/)
  assert.doesNotMatch(component, /领取.{0,20}本周|weeklyMilestone[\s\S]{0,300}onPress/)
})

test('1v1 shows only the server LISTEN_DUEL_BRANCH record and a real empty state', () => {
  const other = task('OTHER_BRANCH', false, { progress: 1, cap: 5 })
  assert.equal(getDailyDuelTask(overview({ passive: [other] })), null)
  const duel = task('LISTEN_DUEL_BRANCH', false, { progress: 2, cap: 5 })
  assert.equal(getDailyDuelTask(overview({ passive: [other, duel] }))?.progress, 2)
  const component = read('src/components/active/ActiveTodayPanel.tsx')
  assert.match(component, /暂无 1v1 个人记录/)
  assert.match(component, /我的记录/)
  assert.doesNotMatch(component, /对手|匹配成功|虚构战绩/)
})

test('New Life task actions use known native routes and claims remain API-driven', () => {
  assert.equal(getMobileTaskRoute({ code: 'DAILY_CHECKIN', actionHref: '/checkin' }), '/checkin')
  assert.equal(getMobileTaskRoute({ code: 'FIRST_BADGE', actionHref: '/badges' }), '/badges')
  assert.equal(getMobileTaskRoute({ code: 'UNMAPPED', actionHref: '/badges' }), undefined)
  assert.equal(getMobileTaskRoute({ code: 'DAILY_CHECKIN' }), undefined)
  assert.match(read('src/components/active/ActiveNewLifePanel.tsx'), /dataSource\.claimNewLifeTask\(taskCode\)/)
})
