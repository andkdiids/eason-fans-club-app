import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { buildGlobalSharePayload, createGlobalShareDispatcher, isShareablePublishedPost, sanitizeShareText } from '@/src/lib/global-share'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('post share uses the verified public route and only approved posts are shareable', () => {
  const payload = buildGlobalSharePayload({ kind: 'post', postId: 'public-post-1', title: '社區新消息', summary: '活動即將開始' })
  assert.equal(payload.webUrl, 'https://ecfc.fans/posts/public-post-1')
  assert.equal(payload.deepLink, 'ecfc://post/public-post-1')
  assert.match(payload.message, /https:\/\/ecfc\.fans\/posts\/public-post-1/u)
  assert.match(payload.message, /活動即將開始/u)
  assert.match(payload.message, /\n/u)
  assert.equal(isShareablePublishedPost('APPROVED'), true)
  assert.equal(isShareablePublishedPost('PENDING'), false)
  assert.equal(isShareablePublishedPost('REJECTED'), false)
})

test('profile share preserves public UID formatting including leading zeros', () => {
  const payload = buildGlobalSharePayload({ kind: 'profile', uid: 1, nickname: '院友' })
  assert.equal(payload.webUrl, 'https://ecfc.fans/user/00001')
  assert.equal(payload.deepLink, 'ecfc://user/00001')
})

test('activity, topic activity, topic, and Salon use verified public routes', () => {
  const activity = buildGlobalSharePayload({ kind: 'activity', activityId: 'event-7', title: '線下聚會', description: '欢迎参加', date: '2026年10月30日', location: '九龙' })
  assert.equal(activity.webUrl, 'https://ecfc.fans/activities/event-7')
  assert.match(activity.message, /2026年10月30日/u)
  assert.match(activity.message, /九龙/u)
  assert.match(activity.message, /欢迎参加/u)
  assert.equal(buildGlobalSharePayload({ kind: 'activity', activityId: 'event-7', title: '線下聚會' }).deepLink, 'ecfc://event-center/event-7')
  assert.equal(buildGlobalSharePayload({ kind: 'topicActivity', activityId: 'topic-event-7', title: '話題活動' }).deepLink, 'ecfc://activities/topic-event-7')
  assert.equal(buildGlobalSharePayload({ kind: 'topic', topicId: 'topic-3', title: '香港生活' }).webUrl, 'https://ecfc.fans/topics/topic-3')
  assert.equal(buildGlobalSharePayload({ kind: 'salon', salonPostId: 'salon-2', title: '街角演出' }).webUrl, 'https://ecfc.fans/salon/salon-2')
})

test('badge and Daily Rx share safe descriptions without private detail routes', () => {
  const badge = buildGlobalSharePayload({ kind: 'badge', name: '金色勋章', rarityLabel: '稀有' })
  assert.equal(badge.webUrl, null)
  assert.equal(badge.deepLink, null)
  assert.equal(badge.message, '勋章：金色勋章 · 稀有\n来自私家E院')
  const prescription = buildGlobalSharePayload({ kind: 'prescription', dateKey: '2026-10-30', songTitle: '今日歌曲' })
  assert.equal(prescription.webUrl, null)
  assert.equal(prescription.deepLink, null)
  assert.equal(prescription.message, '每日处方：今日歌曲 · 2026.10.30\n来自私家E院')
})

test('share content removes credentials and contact data and rejects unsafe route segments', () => {
  const clean = sanitizeShareText('Bearer secret-value hello@example.test +1 415-555-0138')
  assert.doesNotMatch(clean, /Bearer|secret-value|hello@example|415-555/u)
  assert.throws(() => buildGlobalSharePayload({ kind: 'post', postId: '../private', title: '帖子' }))
  assert.throws(() => buildGlobalSharePayload({ kind: 'prescription', dateKey: 'not-a-date', songTitle: '歌曲' }))
  const encoded = buildGlobalSharePayload({ kind: 'post', postId: 'post 21', title: '标题'.repeat(200) })
  assert.equal(encoded.webUrl, 'https://ecfc.fans/posts/post%2021')
  assert.equal(encoded.title.length, 220)
})

test('native share service sends rendered prescription PNG through Expo file sharing', () => {
  const service = source('src/lib/global-share-native.ts')
  const formatter = source('src/lib/global-share.ts')
  const prescription = source('src/components/PrescriptionShareAction.tsx')
  assert.match(service, /shareFile: \(uri, options\) => Sharing\.shareAsync\(uri, options\)/u)
  assert.match(formatter, /mimeType: 'image\/png'/u)
  assert.match(service, /createGlobalShareDispatcher/u)
  assert.match(prescription, /exportPrescriptionPng\(draw, undefined, \{ uid, nickname, avatarUrl \}\)/u)
  assert.match(prescription, /shareGlobalTarget\([^\n]+artwork\.uri/u)
  assert.doesNotMatch(service, /file:\/\/\$\{imageUri\}|console\.(log|info|debug)/u)
})

test('share dispatcher uses injected native adapters without opening a real sharesheet', async () => {
  const textCalls: { title: string; message: string }[] = []
  const fileCalls: { uri: string; options: { mimeType: string; dialogTitle: string; UTI: string } }[] = []
  let availabilityChecks = 0
  const dispatch = createGlobalShareDispatcher({
    shareText: async (payload) => { textCalls.push(payload) },
    isFileSharingAvailable: async () => { availabilityChecks += 1; return true },
    shareFile: async (uri, options) => { fileCalls.push({ uri, options }) },
  })

  await dispatch({ kind: 'profile', uid: 1, nickname: '院友' })
  await dispatch({ kind: 'prescription', dateKey: '2026-10-30', songTitle: '今日歌曲' }, 'content://ecfc/cache/prescription.png')

  assert.equal(textCalls.length, 1)
  assert.equal(textCalls[0]?.title, '分享个人主页')
  assert.match(textCalls[0]?.message || '', /00001/u)
  assert.equal(availabilityChecks, 1)
  assert.equal(fileCalls[0]?.uri, 'content://ecfc/cache/prescription.png')
  assert.equal(fileCalls[0]?.options.mimeType, 'image/png')
  assert.equal(fileCalls[0]?.options.UTI, 'public.png')
})

test('share controls are wired to real detail data and never expose pending posts', () => {
  const post = source('app/post/[postId].tsx')
  const badge = source('app/badges/[badgeId].tsx')
  const formalActivity = source('app/event-center/[activityId].tsx')
  const topicActivity = source('app/activities/[activityId].tsx')
  const topic = source('app/topic/[topicId].tsx')
  const profile = source('src/components/FullProfileV7View.tsx')
  assert.match(post, /isShareablePublishedPost\(post\.moderationStatus\)/u)
  assert.match(badge, /kind: 'badge', name: badge\.name/u)
  assert.match(formalActivity, /kind: 'activity', activityId: activity\.id/u)
  assert.match(topicActivity, /kind: 'topicActivity', activityId: activity\.id/u)
  assert.match(topic, /kind: 'topic', topicId: topic\.id/u)
  assert.match(profile, /shareSalon=\{workType === 'salon'\}/u)
})
