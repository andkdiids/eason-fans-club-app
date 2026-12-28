import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parseActiveSyndromeOverview } from '@/src/lib/active-syndrome'

function read(path: string) {
  return readFileSync(path, 'utf8')
}

test('Growth adapter uses the production GET and authenticated shared API client', () => {
  const source = read('src/api/growth.ts')
  assert.match(source, /apiClient\.get<unknown>\('\/api\/growth'/)
  assert.match(source, /authenticated: true/)
  assert.match(source, /parseActiveSyndromeOverview/)
  assert.doesNotMatch(source, /Math\.random|setTimeout|awardedAmount|points\s*\+/)
  const client = read('src/api/client.ts')
  assert.match(client, /ACTIVE LOAD REQUEST/)
  assert.match(client, /ACTIVE LOAD RESPONSE/)
  assert.match(client, /authTokenPresent: Boolean\(accessToken\)/)
  assert.match(client, /credentialsMode: 'OMIT'/)
  assert.doesNotMatch(client, /ACTIVE LOAD[^\n]*accessToken:/)
})

test('Growth claim follows the Web taskCode contract and never claims weekly milestones from Mobile UI', () => {
  const api = read('src/api/growth.ts')
  const overlay = read('src/components/ActiveSyndromeOverlay.tsx')
  const newLife = read('src/components/active/ActiveNewLifePanel.tsx')
  const primitives = read('src/components/active/ActiveTaskPrimitives.tsx')
  assert.match(api, /apiClient\.post<unknown>\('\/api\/growth\/claim', \{ taskCode \}/)
  assert.match(newLife, /task\.completed && task\.claimed === false/)
  assert.match(primitives, /accessibilityLabel="领取"/)
  assert.match(newLife, /dataSource\.claimNewLifeTask/)
  assert.doesNotMatch(newLife, /apiClient\.post/)
  assert.match(overlay, /dataSource = growthApi/)
  assert.doesNotMatch(overlay, /milestone\.days[\s\S]{0,200}onPress/)
})

test('Growth overview parser preserves server progress, passive rows, weekly auto state and New Life claims', () => {
  const overview = parseActiveSyndromeOverview({
    timezone: 'Asia/Shanghai',
    taskSystemLaunchAt: '2026-09-08T00:00:00.000Z',
    points: 88,
    todayEarned: 7,
    weeklyMilestoneRewards: [],
    today: { dateKey: '2026-09-22', total: 4, completed: 2, complete: false, items: [] },
    passive: { dateKey: '2026-09-22', weekKey: '2026-09-21', items: [{ code: 'POST_LIKED', title: '帖子被点赞', completed: false, progress: 1, cap: 5, earned: 1 }] },
    week: { weekKey: '2026-09-21', completedDays: 2, totalDays: 7, milestones: [{ days: 3, reward: 27, claimable: false, claimed: false }] },
    newLife: { total: 16, completedCount: 1, items: [{ code: 'FIRST_POST', title: '发表第一篇帖子', completed: true, claimed: false, claimedAt: null }] },
    rewardRules: [],
  })
  assert.equal(overview.passive.items[0]?.progress, 1)
  assert.equal(overview.week.milestones[0]?.claimable, false)
  assert.equal(overview.newLife.items[0]?.claimed, false)
})

test('Active Syndrome is a real tab route instead of a global floating overlay', () => {
  const root = read('app/_layout.tsx')
  const tabs = read('app/(tabs)/_layout.tsx')
  const route = read('app/(tabs)/active-syndrome.tsx')
  assert.doesNotMatch(root, /ActiveSyndromeOverlay|growthApi/)
  assert.match(tabs, /<Tabs\.Screen name="active-syndrome"/)
  assert.match(route, /ActiveSyndromeScreen as default/)
  assert.match(root, /<BetaAccessProvider>[\s\S]*<BetaAwareRoot onBootstrapReady=\{markBootstrapReady\} homeHeroCacheReady=\{homeHeroCacheReady\} popupReady=\{launchHidden\} \/>[\s\S]*<\/BetaAccessProvider>/)
})
