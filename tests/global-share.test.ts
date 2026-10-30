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

test('badge and Daily Rx cards have real canonical QR destinations while Rx stays authenticated', () => {
  const badge = buildGlobalSharePayload({ kind: 'badge', name: '金色勋章', rarityLabel: '稀有', uid: 1 })
  assert.equal(badge.webUrl, 'https://ecfc.fans/user/00001/badges')
  assert.equal(badge.deepLink, null)
  assert.equal(badge.message, '勋章：金色勋章 · 稀有\n来自私家E院\nhttps://ecfc.fans/user/00001/badges')
  const prescription = buildGlobalSharePayload({ kind: 'prescription', dateKey: '2026-10-30', songTitle: '今日歌曲' })
  assert.equal(prescription.webUrl, 'https://ecfc.fans/prescription/history?date=2026-10-30')
  assert.equal(prescription.deepLink, null)
  assert.equal(prescription.message, '每日处方：今日歌曲 · 2026.10.30\n来自私家E院\nhttps://ecfc.fans/prescription/history?date=2026-10-30')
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

test('native share service sends a captured image and text through the Android sharesheet', () => {
  const service = source('src/lib/global-share-native.ts')
  const formatter = source('src/lib/global-share.ts')
  const provider = source('src/components/GlobalShareCardProvider.tsx')
  const nativeModule = source('modules/ecfc-global-share/android/src/main/java/expo/modules/ecfcshare/EcfcGlobalShareModule.kt')
  const prescription = source('src/components/PrescriptionShareAction.tsx')
  assert.match(service, /module\.shareImage\(uri, payload\.title, payload\.message\)/u)
  assert.match(nativeModule, /Intent\.ACTION_SEND/u)
  assert.match(nativeModule, /Intent\.EXTRA_STREAM/u)
  assert.match(nativeModule, /Intent\.EXTRA_TEXT/u)
  assert.match(nativeModule, /FLAG_GRANT_READ_URI_PERMISSION/u)
  assert.match(nativeModule, /FileProvider\.getUriForFile/u)
  assert.match(formatter, /mimeType: 'image\/png'/u)
  assert.match(provider, /QRCode value=\{payload\.webUrl\}/u)
  assert.match(provider, /captureRef\(cardRef\.current, \{ format: 'png',[^}]*width: 1080, height: 1440/u)
  assert.match(provider, /resizeMode="contain"/u)
  assert.match(prescription, /exportPrescriptionPng\(draw, undefined, \{ uid, nickname, avatarUrl \}\)/u)
  assert.match(prescription, /shareGlobalTarget\([^\n]+artwork\.uri/u)
  assert.doesNotMatch(service, /file:\/\/\$\{imageUri\}|console\.(log|info|debug)/u)
})

test('share dispatcher uses injected native adapters without opening a real sharesheet', async () => {
  const textCalls: { title: string; message: string }[] = []
  const fileCalls: { uri: string; options: { mimeType: string; dialogTitle: string; UTI: string; message: string } }[] = []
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
  assert.match(fileCalls[0]?.options.message || '', /prescription\/history\?date=2026-10-30/u)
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

test('prescription shelf shares the newest visible artwork from its top-right header', () => {
  const history = source('app/prescription-history.tsx')
  assert.match(history, /<PrescriptionShareAction compact draw=\{latestDraw\}/u)
  assert.match(history, /const latestDraw = records\[0\] \? prescriptionHistoryRecordToDraw\(records\[0\]\) : null/u)
  assert.match(history, /topActions: \{[^}]*flexDirection: 'row'/u)
  assert.doesNotMatch(history, /Share the prescription|分享处方[\s\S]{0,120}ListFooterComponent/u)
})

test('prescription image opens a full-screen zoomable viewer with save and global share actions', () => {
  const detail = source('app/prescription-detail.tsx')
  const viewer = source('src/components/PrescriptionArtworkViewer.tsx')
  assert.match(detail, /<Modal visible=\{fullScreenOpen\}/u)
  assert.match(detail, /<PrescriptionSaveAction compact/u)
  assert.match(detail, /<PrescriptionShareAction compact/u)
  assert.match(detail, /onOpen=\{\(\) => setFullScreenOpen\(true\)\}/u)
  assert.match(viewer, /Gesture\.Pinch\(\)/u)
  assert.match(viewer, /numberOfTaps\(2\)/u)
  assert.match(viewer, /Gesture\.Pan\(\)/u)
})
