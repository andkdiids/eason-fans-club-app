import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(path, 'utf8')
const active = read('src/components/ActiveSyndromeOverlay.tsx')
const center = read('src/components/EcenterSheet.tsx')
const centerApi = read('src/api/ecenter.ts')
const phase6a = read('src/lib/phase6a.ts')
const home = read('app/(tabs)/home.tsx')

test('Active Syndrome keeps the Phase 6 tab and uses scoped quick access without fake chat or Contacts shortcut', () => {
  assert.match(active, /export function ActiveSyndromeScreen/)
  assert.match(active, /getActiveQuickAccessItems\(overview\)/)
  assert.match(active, /router\.push\('\/contacts'\)/)
  assert.match(active, /Alert\.alert\('聊天'/)
  assert.match(active, /notificationsApi\.unreadCount\(\)/)
  assert.doesNotMatch(active, /phase4Api\.friends\(\)/)
  assert.doesNotMatch(active, /通讯录.{0,30}quick|quick.{0,30}通讯录/)
  assert.doesNotMatch(active, /direct-conversations/)
  assert.doesNotMatch(active, /signOut\(/)
})

test('Growth sections use server progress and retain New Life server claims on the tab page', () => {
  assert.match(active, /testID="active-today-section"/)
  assert.match(active, /testID="active-week-section"/)
  assert.match(active, /testID="active-duel-section"/)
  assert.match(active, /renderPendingClaims/)
  assert.match(active, /isNewLifeComplete\(overview\)/)
  assert.match(active, /task\.completed && task\.claimed === false/)
  assert.match(active, /await reload\(\)/)
  assert.match(active, /LISTEN_DUEL_BRANCH/)
  assert.doesNotMatch(active, /weekday|周一|周二|已领取本周|领取周奖励/)
})

test('E院中心 uses a native three-column grid, semantic icons and the server preferences contract', () => {
  assert.match(center, /SymbolView/)
  assert.match(center, /slice\(index, index \+ 3\)/)
  assert.match(center, /gridRow/)
  assert.match(center, /EASON FANS CLUB/)
  assert.match(center, /testID="e-center-edit"/)
  assert.match(center, /ecenterApi\.update/)
  assert.match(center, /ecenterApi\.reset/)
  assert.doesNotMatch(center, /feature\.icon\.slice\(0, 1\)/)
  assert.doesNotMatch(center, /即将接入/)
  assert.match(centerApi, /apiClient\.patch<unknown>\('\/api\/users\/me\/e-center-preferences'/)
  assert.match(centerApi, /itemKey: string; sortOrder: number; hidden: boolean/)
})

test('E院中心 keeps only real Mobile native routes actionable', () => {
  assert.match(phase6a, /CREATE_POST: '\/create-post'/)
  assert.match(phase6a, /CHECKIN: '\/checkin'/)
  assert.match(phase6a, /DAILY_PRESCRIPTION: '\/prescription-history'/)
  assert.match(phase6a, /BADGE_MUSEUM: '\/badges'/)
  assert.match(phase6a, /ENTERTAINMENT: '\/entertainment'/)
  assert.match(phase6a, /NOTIFICATIONS: '\/\(tabs\)\/notifications'/)
})

test('social and center failures stay local and never clear the shared session', () => {
  assert.match(active, /Promise\.allSettled/)
  assert.match(active, /setError\(/)
  assert.match(active, /setUnreadCount/)
  assert.doesNotMatch(active, /signOut\(/)
  assert.match(center, /setErrorMessage/)
  assert.match(center, /setSaveMessage/)
  assert.doesNotMatch(center, /signOut\(/)
})

test('Home E院 data is an explicit equal-width 2x2 grid', () => {
  assert.match(home, /testID="home-stats-row-1"/)
  assert.match(home, /testID="home-stats-row-2"/)
  assert.match(home, /statPressable: \{ flex: 1, minWidth: 0 \}/)
  assert.match(home, /statCell: \{ flex: 1, minWidth: 0/)
  assert.doesNotMatch(home, /width: '48\.5%'/)
  assert.match(home, /home-anywhere-door/)
})
