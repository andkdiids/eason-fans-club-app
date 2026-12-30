import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isBadgeMotionPoster, publicDirectBadgeGif } from '../src/lib/badge-motion-poster'
import { badgeGalleryDisplay, seriesPreviewBadge } from '../src/lib/badges'
import { badgeSeriesProgressUi } from '../src/lib/badge-series-progress'
import type { Badge } from '../src/types/badges'

const poster = 'https://media.ecfc.fans/media/badges/motion-posters/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000002.webp'
const series = { id: 'series', code: 'series', name: 'series', sortOrder: 1 }
function badge(overrides: Partial<Badge> = {}): Badge {
  return { id: 'id', name: 'badge', imageUrl: poster, effectType: 'NONE', nicknameEffect: 'NONE', nicknameColor: null, nicknameGradientStart: null, nicknameGradientEnd: null, rarity: 'RARE', description: '介绍', acquisitionDescription: '条件', visibility: 'PUBLIC', grantType: 'AUTO', isWearable: true, isEnabled: true, sortOrder: 0, status: 'OBTAINED', obtainedAt: null, isEquipped: false, series, ...overrides }
}

test('only official generated poster path opts into the protected motion endpoint, never constructs a GIF URL', () => {
  assert.equal(isBadgeMotionPoster(poster), true)
  assert.equal(isBadgeMotionPoster(poster.replace('https://media.ecfc.fans', '')), true)
  for (const value of [null, 'https://media.ecfc.fans/path.webp', poster.replace('media.ecfc.fans', 'evil.test'), poster + '?secret=1', poster + '#token', '//' + poster.slice(8), poster.replace('.webp', '.gif')]) {
    assert.equal(isBadgeMotionPoster(value), false)
  }
  assert.equal((badgeGalleryDisplay(badge()).badge as Record<string, unknown>).motion, true)
  for (const candidate of [badge({visibility:'SECRET'}), badge({visibility:'HIDDEN'}), badge({isGrayed:true}), badge({isEnabled:false}), badge({ imageUrl:'https://media.ecfc.fans/static.png' })]) {
    assert.equal((badgeGalleryDisplay(candidate).badge as Record<string, unknown>).motion, undefined)
  }
  const hidden = badgeGalleryDisplay(badge({ visibility:'HIDDEN', status:'HIDDEN' }))
  assert.equal(hidden.badge.imageUrl, null)
  assert.equal(hidden.badge.name, '未揭晓收藏款')
})

test('series thumbnail never selects concealed or hidden artwork, prefers visible owned then public', () => {
  const hidden = badge({id:'secret', visibility:'SECRET'})
  const unowned = badge({id:'public',status:'NOT_OBTAINED'})
  const owned = badge({id:'owned'})
  assert.equal(seriesPreviewBadge([hidden, unowned, owned], 'series')?.id, 'owned')
  assert.equal(seriesPreviewBadge([hidden, unowned], 'series')?.id, 'public')
  assert.equal(seriesPreviewBadge([hidden], 'series'), undefined)
  assert.equal(seriesPreviewBadge([owned], 'different'), undefined)
  assert.equal(badgeSeriesProgressUi({collected:9,total:9,percentage:100,completed:false,completionState:'INCOMPLETE_UNDISCLOSED'}).percentage,null)
})

test('game hub retains all four existing routes and upcoming disabled options in themed screen', () => {
  const home = readFileSync('app/entertainment/index.tsx','utf8')
  for (const path of ['/shun-master','/entertainment/listen','/entertainment/listen/mistakes','/entertainment/rankings']) assert.ok(home.includes("router.push('" + path + "')"))
  assert.match(home, /<Screen edges=/)
  assert.doesNotMatch(home, /<Screen[^>]+style=/)
  assert.match(home, /更多玩法/)
  assert.match(home, /disabled: true/)
})

test('gallery uses compact responsive grid and server progress without inline GIF requests', () => {
  const gallery = readFileSync('app/badges.tsx','utf8')
  const detail = readFileSync('src/components/BadgeDetailImage.tsx','utf8')
  assert.match(gallery, /numColumns=\{columns\}/)
  assert.match(gallery, /progress.percentage !== null/)
  assert.match(gallery, /active=\{false\}/)
  assert.doesNotMatch(gallery, /api\/badges\//)
  assert.match(detail, /usePublicBadgeMotion\(badge.id, enabled\)/)
  assert.match(detail, /!ready \|\| failed \? <BadgeImage/)
  assert.match(detail, /onError=\{\(\) => setFailed\(true\)\}/)
})

test('legacy direct GIF fallback accepts only already exposed first-party badge paths', () => {
  assert.equal(publicDirectBadgeGif('https://media.ecfc.fans/media/badges/2026/example.gif'),'https://media.ecfc.fans/media/badges/2026/example.gif')
  assert.equal(publicDirectBadgeGif('/badges/example.gif'),'https://ecfc.fans/badges/example.gif')
  for (const bad of ['https://external.invalid/badges/example.gif','https://media.ecfc.fans/media/badges/motion/id/display.gif','/badges/raw/id/original.gif','/badges/private/example.gif','/badge-gif/raw/original.gif','/badges/original.gif','/badges/test.gif?key=secret','//media.ecfc.fans/badges/test.gif',poster]) assert.equal(publicDirectBadgeGif(bad),undefined)
})