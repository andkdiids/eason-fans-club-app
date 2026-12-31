import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { buildGlobalShareFriendMessage, buildGlobalShareLinkPayload, buildGlobalSharePayload, createGlobalShareDispatcher, firstPostImageCandidates, isShareablePublishedPost, sanitizeShareText } from '@/src/lib/global-share'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('post share uses one public canonical URL for message and QR, with a natural source label', () => {
  const payload = buildGlobalSharePayload({ kind: 'post', postId: 'public-post-1', title: '社區新消息', summary: '活动即将开始', authorName: 'Andkdiids' })
  assert.equal(payload.canonicalUrl, 'https://ecfc.fans/posts/public-post-1')
  assert.equal(payload.deepLink, 'ecfc://post/public-post-1')
  assert.match(payload.message, /https:\/\/ecfc\.fans\/posts\/public-post-1/u)
  assert.match(payload.message, /活动即将开始/u)
  assert.match(payload.message, /发布者：Andkdiids/u)
  assert.match(payload.message, /来自 私家E院 App/u)
  assert.equal(payload.source, 'app')
  assert.equal(isShareablePublishedPost('APPROVED'), true)
  assert.equal(isShareablePublishedPost('PENDING'), false)
  assert.equal(isShareablePublishedPost('REJECTED'), false)
})

test('post card uses the first original image and only falls back to that image thumbnail', () => {
  const candidates = firstPostImageCandidates([
    { url: 'https://media.ecfc.fans/posts/first-original.jpg', thumbnail: 'https://media.ecfc.fans/posts/first-thumb.jpg' },
    { url: 'https://media.ecfc.fans/posts/second.jpg', thumbnail: 'https://media.ecfc.fans/posts/second-thumb.jpg' },
  ])
  assert.deepEqual(candidates, ['https://media.ecfc.fans/posts/first-original.jpg', 'https://media.ecfc.fans/posts/first-thumb.jpg'])
  assert.deepEqual(firstPostImageCandidates([{ thumbnail: 'https://media.ecfc.fans/posts/only-thumb.jpg' }]), ['https://media.ecfc.fans/posts/only-thumb.jpg'])
  assert.deepEqual(firstPostImageCandidates([]), [])
})

test('post payload carries original image, author avatar and reliable publish date into the card', () => {
  const post = source('app/post/[postId].tsx')
  const provider = source('src/components/GlobalShareCardProvider.tsx')
  assert.match(post, /firstPostImageCandidates\(post\.media\)\[0\]/u)
  assert.match(post, /imageFallbackUrl: firstPostImageCandidates\(post\.media\)\[1\]/u)
  assert.match(post, /authorAvatarUrl: authorAvatar\(post\)/u)
  assert.match(post, /publishedAt: post\.publishedAt \|\| post\.createdAt/u)
  assert.match(provider, /<Avatar uri=\{authorAvatarUri\} label=\{authorName\}/u)
  assert.match(provider, /postTarget \? <View style=\{styles\.authorRow\}/u)
  assert.match(provider, /postDate\(target\.publishedAt\)/u)
})

test('text-only post share has no fake media placeholder, and failed image loads settle to text-only layout', () => {
  const provider = source('src/components/GlobalShareCardProvider.tsx')
  const noImagePayload = buildGlobalSharePayload({ kind: 'post', postId: 'post-no-image', title: '文字帖子', summary: '只有文字内容' })
  assert.equal(noImagePayload.imageUrl, null)
  assert.match(provider, /imageUri && !imageFailed \? <View style=\{\[styles\.mediaFrame/u)
  assert.doesNotMatch(provider, /placeholderMark|placeholderText|品牌占位图/u)
  assert.match(provider, /原图与备用缩略图均未能载入，已自动改用文字卡片/u)
  assert.match(provider, /const onMainImageError = \(\) =>/u)
})

test('App and Web sources are human-readable, canonical URLs remain clean, and long text is bounded', () => {
  const target = { kind: 'post' as const, postId: 'post-21', title: '标题'.repeat(200), summary: '正文'.repeat(300) }
  const app = buildGlobalSharePayload(target, 'app')
  const web = buildGlobalSharePayload(target, 'web')
  assert.equal(app.sourceLabel, '来自 私家E院 App')
  assert.equal(web.sourceLabel, '来自 私家E院 Web')
  assert.equal(app.canonicalUrl, 'https://ecfc.fans/posts/post-21')
  assert.equal(app.canonicalUrl, web.canonicalUrl)
  assert.doesNotMatch(app.canonicalUrl || '', /utm_source|localhost|file:|content:/iu)
  assert.match(app.message, /来自 私家E院 App/u)
  assert.match(web.message, /来自 私家E院 Web/u)
  assert.equal(app.title.length, 220)
  assert.ok(app.message.length < 600)
})

test('profile share preserves public UID formatting including leading zeros', () => {
  const payload = buildGlobalSharePayload({ kind: 'profile', uid: 1, nickname: '院友' })
  assert.equal(payload.canonicalUrl, 'https://ecfc.fans/user/00001')
  assert.equal(payload.deepLink, 'ecfc://user/00001')
  assert.match(payload.message, /UID 00001/u)
})

test('activity, topic activity, topic, badge and Salon use verified public routes', () => {
  const activity = buildGlobalSharePayload({ kind: 'activity', activityId: 'event-7', title: '線下聚會', description: '欢迎参加', date: '2026年10月30日', location: '九龙' })
  assert.equal(activity.canonicalUrl, 'https://ecfc.fans/activities/event-7')
  assert.match(activity.message, /2026年10月30日/u)
  assert.match(activity.message, /九龙/u)
  assert.match(activity.message, /欢迎参加/u)
  assert.equal(buildGlobalSharePayload({ kind: 'activity', activityId: 'event-7', title: '線下聚會' }).deepLink, 'ecfc://event-center/event-7')
  assert.equal(buildGlobalSharePayload({ kind: 'topicActivity', activityId: 'topic-event-7', title: '話題活動' }).deepLink, 'ecfc://activities/topic-event-7')
  assert.equal(buildGlobalSharePayload({ kind: 'topic', topicId: 'topic-3', title: '香港生活' }).canonicalUrl, 'https://ecfc.fans/topics/topic-3')
  assert.equal(buildGlobalSharePayload({ kind: 'salon', salonPostId: 'salon-2', title: '街角演出' }).canonicalUrl, 'https://ecfc.fans/salon/salon-2')
  assert.equal(buildGlobalSharePayload({ kind: 'salon', salonPostId: 'salon-2', title: '街角演出' }).deepLink, 'ecfc://salon/salon-2')
  assert.equal(buildGlobalSharePayload({ kind: 'badge', name: '金色勋章', rarityLabel: '稀有', uid: 1 }).canonicalUrl, 'https://ecfc.fans/user/00001/badges')
})

test('prescription shares keep their image and source but do not invent a private-history URL or QR target', () => {
  const prescription = buildGlobalSharePayload({ kind: 'prescription', dateKey: '2026-10-30', songTitle: '今日歌曲' })
  const provider = source('src/components/GlobalShareCardProvider.tsx')
  assert.equal(prescription.canonicalUrl, null)
  assert.equal(prescription.deepLink, null)
  assert.equal(prescription.message, '每日处方：今日歌曲 · 2026.10.30\n来自 私家E院 App')
  assert.match(provider, /payload\.canonicalUrl \? <>/u)
  assert.match(provider, /QRCode value=\{payload\.canonicalUrl\}/u)
  assert.match(provider, /payload\.canonicalUrl\.replace/u)
})

test('share text sanitizes contact details and rejects unsafe route segments and invalid dates', () => {
  const clean = sanitizeShareText('Bearer secret-value hello@example.test +1 415-555-0138')
  assert.doesNotMatch(clean, /Bearer|secret-value|hello@example|415-555/u)
  assert.throws(() => buildGlobalSharePayload({ kind: 'post', postId: '../private', title: '帖子' }))
  assert.throws(() => buildGlobalSharePayload({ kind: 'prescription', dateKey: 'not-a-date', songTitle: '歌曲' }))
})

test('Android native image sharing includes PNG stream, text URL, secure URI grant and the same QR canonical target', () => {
  const service = source('src/lib/global-share-native.ts')
  const formatter = source('src/lib/global-share.ts')
  const provider = source('src/components/GlobalShareCardProvider.tsx')
  const nativeModule = source('modules/ecfc-global-share/android/src/main/java/expo/modules/ecfcshare/EcfcGlobalShareModule.kt')
  assert.match(service, /module\.shareImage\(uri, payload\.title, payload\.message\)/u)
  assert.match(nativeModule, /Intent\.ACTION_SEND/u)
  assert.match(nativeModule, /Intent\.EXTRA_STREAM/u)
  assert.match(nativeModule, /Intent\.EXTRA_TEXT/u)
  assert.match(nativeModule, /FLAG_GRANT_READ_URI_PERMISSION/u)
  assert.match(nativeModule, /FileProvider\.getUriForFile/u)
  assert.match(formatter, /mimeType: 'image\/png'/u)
  assert.match(provider, /QRCode value=\{payload\.canonicalUrl\}/u)
  assert.match(provider, /payload\.canonicalUrl\.replace/u)
  assert.match(provider, /captureRef\(cardRef\.current, \{ format: 'png',[^}]*width: 1080, height: 1440/u)
  assert.match(provider, /source=\{require\('\.\.\/\.\.\/assets\/images\/icon\.png'\)\}/u)
  assert.match(provider, /imageAttempt \+ 1 < imageCandidates\.length/u)
  assert.doesNotMatch(service, /file:\/\/\$\{imageUri\}|console\.(log|info|debug)/u)
})

test('dispatcher sends captured PNG and matching canonical text, while image failure safely keeps text sharing', async () => {
  const textCalls: { title: string; message: string }[] = []
  const fileCalls: { uri: string; options: { mimeType: string; dialogTitle: string; UTI: string; message: string } }[] = []
  let availabilityChecks = 0
  const dispatch = createGlobalShareDispatcher({
    shareText: async (payload) => { textCalls.push(payload) },
    isFileSharingAvailable: async () => { availabilityChecks += 1; return true },
    shareFile: async (uri, options) => { fileCalls.push({ uri, options }) },
  })

  await dispatch({ kind: 'profile', uid: 1, nickname: '院友' })
  await dispatch({ kind: 'post', postId: 'post-21', title: '图文帖子', imageUrl: 'https://media.ecfc.fans/posts/first.jpg' }, 'file:///cache/post.png')
  await dispatch({ kind: 'prescription', dateKey: '2026-10-30', songTitle: '今日歌曲' }, 'file:///cache/prescription.png')

  assert.equal(textCalls.length, 1)
  assert.equal(textCalls[0]?.title, '分享个人主页')
  assert.match(textCalls[0]?.message || '', /00001/u)
  assert.equal(availabilityChecks, 2)
  assert.equal(fileCalls[0]?.uri, 'file:///cache/post.png')
  assert.equal(fileCalls[0]?.options.mimeType, 'image/png')
  assert.equal(fileCalls[0]?.options.UTI, 'public.png')
  assert.match(fileCalls[0]?.options.message || '', /https:\/\/ecfc\.fans\/posts\/post-21/u)
  assert.match(fileCalls[1]?.options.message || '', /来自 私家E院 App/u)
  assert.doesNotMatch(fileCalls[1]?.options.message || '', /prescription\/history/u)
})

test('share controls remain wired to real entity data and pending posts stay private', () => {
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
  assert.doesNotMatch(profile, /shareSalon=/u)
  assert.doesNotMatch(source('src/components/FullProfileView.tsx'), /tileShareButton|shareTarget=/u)
  const salonDetail = source('src/features/salon/detail.tsx')
  assert.match(salonDetail, /canShareSalon\(post\)\?<GlobalShareButton target=\{\{kind:'salon',salonPostId:id/u)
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

test('RC4 share panel exposes independent friend, image, and link actions without eager card generation', () => {
  const provider = source('src/components/GlobalShareCardProvider.tsx')
  const native = source('src/lib/global-share-native.ts')
  const button = source('src/components/GlobalShareButton.tsx')
  assert.match(button, /shareGlobalTarget\(target\)/u)
  assert.match(native, /openGlobalShareMenu\(\{ target, imageUri, source, prepareImage \}\)/u)
  assert.match(provider, /私信给好友/u)
  assert.match(provider, /分享图片/u)
  assert.match(provider, /分享链接/u)
  assert.match(provider, /const shareAsImage = useCallback\(async \(\) =>/u)
  assert.match(provider, /await request\.prepareImage\?\.\(\)/u)
  assert.match(provider, /onPress=\{\(\) => void shareAsImage\(\)\}/u)
  assert.match(provider, /onPress=\{\(\) => void shareAsLink\(\)\}/u)
  assert.match(provider, /shareGlobalLink\(request\.target\)/u)
  assert.doesNotMatch(provider.slice(provider.indexOf('const openShareMenu'), provider.indexOf('const shareToFriend')), /captureRef|prepareImage\?\.\(\)/u)
})

test('RC4 link sharing uses canonical HTTPS text, has no image stream, and supports copy', () => {
  const target = { kind: 'post' as const, postId: 'rc4-post-1', title: '一篇帖子', authorName: 'Andkdiids' }
  const link = buildGlobalShareLinkPayload(target)
  const native = source('src/lib/global-share-native.ts')
  const module = source('modules/ecfc-global-share/android/src/main/java/expo/modules/ecfcshare/EcfcGlobalShareModule.kt')
  assert.ok(link)
  assert.equal(link.canonicalUrl, 'https://ecfc.fans/posts/rc4-post-1')
  assert.match(link.message, /https:\/\/ecfc\.fans\/posts\/rc4-post-1/u)
  assert.doesNotMatch(link.canonicalUrl, /utm_|localhost|ecfc:\/\//u)
  const intentStart = module.indexOf('AsyncFunction("shareTextLink")')
  const intentEnd = module.indexOf('\n    }', intentStart)
  const textIntent = intentStart >= 0 && intentEnd > intentStart ? module.slice(intentStart, intentEnd) : ''
  assert.match(textIntent, /Intent\.ACTION_SEND/u)
  assert.match(textIntent, /type = "text\/plain"/u)
  assert.match(textIntent, /Intent\.EXTRA_TEXT/u)
  assert.match(textIntent, /Intent\.EXTRA_SUBJECT/u)
  assert.doesNotMatch(textIntent, /EXTRA_STREAM|ClipData|FileProvider/u)
  assert.match(native, /module\.shareTextLink\(link\.title, link\.message\)/u)
  assert.match(native, /Clipboard\.setStringAsync\(link\.canonicalUrl\)/u)
})

test('RC4 in-app friend share uses existing contacts, server-authorized DM, and stable retry id', () => {
  const contacts = source('app/contacts.tsx')
  const friendText = buildGlobalShareFriendMessage({ kind: 'profile', uid: 8, nickname: '院友' })
  assert.match(friendText, /https:\/\/ecfc\.fans\/user\/00008/u)
  assert.match(contacts, /useLocalSearchParams<\{ shareText\?: string \| string\[\]; shareTitle\?: string \| string\[\]; sharePostId\?: string \| string\[\]; shareGeneration\?: string \| string\[\] \}>\(\)/u)
  const contactsPanel = source('src/components/active/ActiveContactsPanel.tsx')
  assert.match(contactsPanel, /phase4Api\.friendsDirectory\(selectedGroup\)/u)
  assert.match(contactsPanel, /directMessagesApi\.openForUid\(friend\.uid\)/u)
  assert.match(contactsPanel, /directMessagesApi\.sendText\(conversationId, shareText, clientMessageId\)/u)
  assert.match(contactsPanel, /shareMessageIds\.current\.set\(conversationId, clientMessageId\)/u)
  assert.match(contactsPanel, /发送分享/u)
  assert.doesNotMatch(contactsPanel, /shareGlobalImage|Share\.share/u)
})

test('daily prescription shares the original exported PNG directly through the native sharesheet', () => {
  const action = source('src/components/PrescriptionShareAction.tsx')
  const checkin = source('app/daily-prescription.tsx')
  assert.match(action, /import \* as Sharing from 'expo-sharing'/u)
  assert.match(action, /const image = await exportPrescriptionPng\(draw, undefined, \{ uid, nickname, avatarUrl \}\)/u)
  assert.match(action, /Sharing\.shareAsync\(image\.uri, \{ mimeType: 'image\/png'/u)
  assert.doesNotMatch(action, /shareGlobalTarget|GlobalShareCardProvider|二维码|exportGlobalShare/u)
  assert.match(checkin, /<PrescriptionActionMenu draw=\{prescription\.draw\}/u)
  const menu = source('src/components/PrescriptionActionMenu.tsx')
  assert.match(menu, /<PrescriptionSaveAction menuItem draw=\{draw\}/u)
  assert.match(menu, /<PrescriptionShareAction menuItem draw=\{draw\}/u)
  assert.match(menu, /Clipboard\.setStringAsync\(draw\.lyric\.text\)/u)
})

test('clinic card and link share use the same canonical record URL and preserve the native fallback', () => {
  const target = { kind: 'clinic' as const, recordId: 'crecord123', title: '树洞 · 听我讲就好', summary: '联络地址 qa@example.invalid' }
  const card = buildGlobalSharePayload(target)
  const link = buildGlobalShareLinkPayload(target)
  assert.equal(card.canonicalUrl, 'https://ecfc.fans/clinic/crecord123')
  assert.equal(card.deepLink, 'ecfc://clinic/crecord123')
  assert.equal(link?.canonicalUrl, card.canonicalUrl)
  assert.doesNotMatch(card.message, /qa@example\.invalid/u)
})
