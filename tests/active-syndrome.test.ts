import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  activeTaskStatusLabel,
  formatActiveTaskProgress,
  parseActiveSyndromeOverview,
  serverProgressPercent,
} from '@/src/lib/active-syndrome'

function read(path: string) {
  return readFileSync(path, 'utf8')
}

const serverOverview = {
  timezone: 'Asia/Shanghai',
  taskSystemLaunchAt: '2026-09-07T16:00:00.000Z',
  points: 123,
  todayEarned: 7,
  today: {
    dateKey: '2026-09-22',
    total: 7,
    completed: 3,
    complete: false,
    items: [
      { code: 'DAILY_CHECKIN', title: '每日挂号', completed: true, progress: 1, cap: 1, reward: 0, actionHref: '/checkin' },
    ],
  },
  passive: {
    dateKey: '2026-09-22',
    weekKey: '2026-09-21',
    items: [
      { code: 'POST_COMMENT_RECEIVED', title: '帖子被回复', completed: false, progress: 1, cap: 5, earned: 2 },
    ],
  },
  week: {
    weekKey: '2026-09-21',
    completedDays: 2,
    totalDays: 7,
    milestones: [
      { days: 3, reward: 27, claimable: false, claimed: false },
      { days: 5, reward: 50, claimable: false, claimed: false },
      { days: 7, reward: 74, claimable: false, claimed: false },
    ],
  },
  newLife: {
    total: 16,
    completedCount: 1,
    items: [
      { code: 'FIRST_POST', title: '发表第一篇帖子', completed: true, claimed: false, claimedAt: null },
    ],
  },
  rewardRules: [],
}

test('active syndrome parser preserves server-owned progress, rewards, timezone and milestones', () => {
  const overview = parseActiveSyndromeOverview(serverOverview)
  assert.equal(overview.timezone, 'Asia/Shanghai')
  assert.equal(overview.today.completed, 3)
  assert.equal(overview.today.total, 7)
  assert.equal(overview.points, 123)
  assert.equal(overview.week.milestones[0]?.reward, 27)
  assert.equal(overview.newLife.total, 16)
  assert.equal(overview.today.items[0]?.actionHref, '/checkin')
})

test('active syndrome parser rejects missing progress contract instead of inventing defaults', () => {
  const invalid = structuredClone(serverOverview) as { today: { items: Record<string, unknown>[] } }
  delete invalid.today.items[0].completed
  assert.throws(() => parseActiveSyndromeOverview(invalid), /INVALID_ACTIVE_SYNDROME_TASK_COMPLETED/)
})

test('display helpers only format values already returned by the server', () => {
  const task = parseActiveSyndromeOverview(serverOverview).today.items[0]
  assert.equal(formatActiveTaskProgress(task), '1/1')
  assert.equal(activeTaskStatusLabel(task), '已完成')
  assert.equal(serverProgressPercent(3, 7), 43)
  assert.equal(serverProgressPercent(0, 0), 0)
})

test('active syndrome is a focused safe-area tab screen with server-owned progress and no floating/modal shell', () => {
  const screen = read('src/components/ActiveSyndromeOverlay.tsx')
  const route = read('app/(tabs)/active-syndrome.tsx')
  assert.match(route, /ActiveSyndromeScreen as default/)
  assert.match(screen, /export function ActiveSyndromeScreen/)
  assert.match(screen, /useFocusEffect/)
  assert.match(screen, /testID="active-syndrome-screen"/)
  assert.doesNotMatch(screen, /<Modal|floatingButton|打开活跃症/)
  assert.match(screen, /dataSource\.getOverview/)
  assert.match(screen, /dataSource = growthApi/)
  const newLifePanel = read('src/components/active/ActiveNewLifePanel.tsx')
  assert.match(newLifePanel, /claimNewLifeTask/)
  assert.match(newLifePanel, /claimingTaskRef\.current/)
  assert.match(newLifePanel, /await reload\(\)/)
  assert.doesNotMatch(screen, /weekly.*claim|领取.*本周|本周.*领取/i)
  assert.doesNotMatch(screen, /Math\.random/)
  assert.doesNotMatch(screen, /setOverview\([^)]*\+/)
  assert.doesNotMatch(screen, /reward.*\+/)
})

test('parallel shell files remain untouched by the isolated feature', () => {
  const rootLayout = read('app/_layout.tsx')
  assert.match(rootLayout, /SafeAreaProvider/)
})
