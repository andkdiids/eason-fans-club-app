import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import type { ApiClient } from '@/src/api/client'
import { activityCheckinUrl, eventCenterApi } from '@/src/api/event-center'
import { stickersApi } from '@/src/api/stickers'
import { ECENTER_NATIVE_ROUTES } from '@/src/lib/phase6a'

function mockClient(payloads: unknown[]) {
  const calls: { method: string; path: string; options?: unknown; body?: unknown }[] = []
  let index = 0
  const client = {
    get: async (path: string, options: unknown, parse?: (value: unknown) => unknown) => {
      calls.push({ method: 'GET', path, options })
      const payload = payloads[index++]
      return parse ? parse(payload) : payload
    },
    post: async (path: string, body?: unknown, options?: unknown, parse?: (value: unknown) => unknown) => {
      calls.push({ method: 'POST', path, body, options })
      const payload = payloads[index++]
      return parse ? parse(payload) : payload
    },
    request: async (path: string, options?: unknown, parse?: (value: unknown) => unknown) => {
      calls.push({ method: 'REQUEST', path, options })
      const payload = payloads[index++]
      return parse ? parse(payload) : payload
    },
  } as unknown as ApiClient
  return { client, calls }
}

const pack = { id: 'pack-0001', name: '真实合集', description: '服务端介绍', coverUrl: 'https://cdn.example/cover.png', iconUrl: null, type: 'STATIC', category: '音乐', isOfficial: true, creator: null, stickerCount: 2, downloadCount: 10, addedByCount: 4, added: false, createdAt: '2026-10-01T00:00:00.000Z' }
const activity = { id: 'activity-0001', title: '真实活动', description: '服务端活动介绍', type: 'OFFLINE', status: 'PUBLISHED', displayStatus: 'UPCOMING', verificationMode: 'QR', registrationFee: 12, signupCount: 3, startsAt: '2026-11-01T00:00:00.000Z' }

test('sticker store maps real server catalogue, details, personal library, and add/remove responses', async () => {
  const { client, calls } = mockClient([
    { success: true, packs: [pack], total: 1, page: 1, pageSize: 24, categories: ['音乐'] },
    { success: true, pack: { ...pack, copyright: '许可信息', stickers: [{ id: 'sticker-01', name: '你好', url: 'https://cdn.example/01.png', type: 'STATIC', packId: pack.id }] } },
    { success: true, packs: [{ id: pack.id, name: pack.name, coverUrl: pack.coverUrl }], stickersByPack: { [pack.id]: [{ id: 'sticker-01' }, { id: 'sticker-02' }] } },
    { success: true, added: true },
    { success: true, removed: true },
  ])
  const listed = await stickersApi.list({ sort: 'new', category: '音乐' }, client)
  assert.equal(listed.packs[0]?.name, '真实合集')
  assert.deepEqual(listed.categories, ['音乐'])
  assert.equal((await stickersApi.detail(pack.id, client)).pack.stickers.length, 1)
  assert.equal((await stickersApi.library(client)).packs[0]?.stickerCount, 2)
  assert.deepEqual(await stickersApi.add(pack.id, client), { added: true })
  assert.deepEqual(await stickersApi.remove(pack.id, client), { removed: true })
  assert.match(calls[0]!.path, /^\/api\/stickers\/store\?sort=new.*category=%E9%9F%B3%E4%B9%90/)
  assert.equal(calls[0]!.options && (calls[0]!.options as { authenticated?: boolean }).authenticated, true)
  assert.equal(calls[2]!.path, '/api/stickers/center?mode=picker')
  assert.equal(calls[3]!.method, 'POST')
  assert.equal(calls[4]!.options && (calls[4]!.options as { method?: string }).method, 'DELETE')
})

test('event center reads public activity data and authenticated detail/registration state', async () => {
  const registration = { id: 'registration-0001', status: 'ACTIVE', registeredAt: '2026-10-20T00:00:00.000Z', verificationToken: 'private-own-token', verificationMethod: 'QR', paidRegistrationFee: 12 }
  const lottery = {
    id: 'lottery-0001', title: '活动抽奖', description: '活动结束后开奖', drawAt: '2026-11-02T10:00:00.000Z', status: 'DRAWN', eligibleCount: 10, winnerCount: 2, drawnAt: '2026-11-02T10:01:00.000Z',
    prizes: [{ id: 'prize-01', tierName: '一等奖', name: '纪念徽章', imageUrl: 'https://cdn.example/prize.png', description: null, quantity: 2, prizeType: 'VIRTUAL', virtualPrizeType: 'BADGE', badge: { id: 'badge-01', name: '纪念徽章', imageUrl: 'https://cdn.example/badge.png' }, registrationFeeAmount: null }],
    winner: { tierName: '一等奖', prizeName: '纪念徽章', prizeType: 'VIRTUAL', virtualPrizeType: 'BADGE', badge: { id: 'badge-01', name: '纪念徽章', imageUrl: 'https://cdn.example/badge.png' }, registrationFeeAmount: null, redemptionStatus: 'PENDING', redemptionState: null, redeemable: false, fulfillmentStatus: 'FULFILLED', fulfilledAt: '2026-11-02T10:02:00.000Z', redeemedAt: null },
  }
  const { client, calls } = mockClient([
    { activities: [activity], total: 1, page: 1, pageSize: 20, pageCount: 1 },
    { activity, questions: [{ id: 'question-01', title: '姓名', type: 'TEXT', required: true, options: [] }], registration, lotteries: [lottery], isRegistered: true, registrationCount: 3, registrationStatus: 'ACTIVE', registrationState: 'AVAILABLE', canRegister: false },
    { registrations: [{ activity, registration }], page: 1, pageSize: 20, total: 1, hasMore: false },
    { participations: [], page: 1, pageSize: 20, total: 0, hasMore: false },
    { ok: true },
    { ok: true },
  ])
  assert.equal((await eventCenterApi.list({}, client)).activities[0]?.title, '真实活动')
  assert.equal((calls[0]!.options as { authenticated?: boolean }).authenticated, undefined)
  const detail = await eventCenterApi.detail(activity.id, client)
  assert.equal(detail.activity.verificationMode, 'QR')
  assert.equal(detail.registration?.verificationToken, 'private-own-token')
  assert.equal(detail.registration?.verificationMethod, 'QR')
  assert.equal(detail.lotteries[0]?.prizes[0]?.name, '纪念徽章')
  assert.equal(detail.lotteries[0]?.winner?.prizeName, '纪念徽章')
  assert.equal(activityCheckinUrl('private token/01'), 'https://ecfc.fans/activities/checkin/private%20token%2F01')
  assert.equal((calls[1]!.options as { authenticated?: boolean }).authenticated, true)
  const mine = await eventCenterApi.mine({}, client)
  assert.equal(mine.registrations[0]?.kind, 'registration')
  if (mine.registrations[0]?.kind === 'registration') assert.equal(mine.registrations[0].registration.status, 'ACTIVE')
  assert.equal(calls[2]!.path, '/api/activities/me/registrations?page=1&pageSize=20')
  assert.equal(calls[3]!.path, '/api/activities/me/topic-participations?page=1&pageSize=20')
  assert.equal((calls[3]!.options as { authenticated?: boolean }).authenticated, true)
  await eventCenterApi.register(activity.id, { 'question-01': '小明' }, client)
  assert.deepEqual(calls[4]!.body, { confirm: true, answers: { 'question-01': '小明' } })
  await eventCenterApi.cancelRegistration(activity.id, client)
  assert.match(calls[5]!.path, /\/register\/cancel$/)
})

test('My Registrations adds only approved, counted topic participation once per activity', async () => {
  const topicActivity = { ...activity, id: 'topic-activity-01', type: 'TOPIC_ACTIVITY', activityPostId: 'post-topic-01' }
  const normalTopicDuplicate = { ...topicActivity, id: 'topic-activity-01' }
  const topicParticipation = {
    activity: topicActivity,
    submissionCount: 3,
    approvedSubmissionCount: 2,
    pendingSubmissionCount: 1,
    rejectedSubmissionCount: 0,
    status: 'APPROVED',
    countedInActivity: true,
    rewardStatus: 'GRANTED',
  }
  const ordinary = { registrations: [
    { activity: normalTopicDuplicate, registration: { id: 'legacy-fake-registration', status: 'ACTIVE' } },
    { activity: { ...activity, id: 'ordinary-01' }, registration: { id: 'registration-ordinary', status: 'ACTIVE' } },
  ], page: 1, pageSize: 20, total: 2, hasMore: false }
  const topic = { participations: [
    topicParticipation,
    { ...topicParticipation, approvedSubmissionCount: 3 },
    { ...topicParticipation, activity: { ...topicActivity, id: 'topic-pending' }, approvedSubmissionCount: 0, status: 'PENDING', countedInActivity: false },
    { ...topicParticipation, activity: { ...topicActivity, id: 'topic-rejected' }, approvedSubmissionCount: 0, status: 'REJECTED', countedInActivity: false },
  ], page: 1, pageSize: 20, total: 3, hasMore: false }
  const { client, calls } = mockClient([ordinary, topic])
  const result = await eventCenterApi.mine({}, client)
  assert.deepEqual(result.registrations.map((item) => item.activity.id), ['ordinary-01', 'topic-activity-01'])
  assert.equal(result.registrations[1]?.kind, 'topic-participation')
  if (result.registrations[1]?.kind === 'topic-participation') assert.equal(result.registrations[1].participation.approvedSubmissionCount, 2)
  assert.equal(calls.length, 2)
})

test('activity winner mapping exposes only public winner fields and the drawn detail UI links profiles', async () => {
  const drawn = { ...activity, id: 'drawn-event' }
  const payload = {
    activity: drawn, questions: [], registration: null, isRegistered: false, registrationCount: 10, registrationState: 'ENDED', canRegister: false,
    lotteries: [{
      id: 'draw-1', title: '公开开奖', status: 'DRAWN', eligibleCount: 10, winnerCount: 1, drawnAt: '2026-11-02T10:00:00.000Z', drawAt: '2026-11-02T10:00:00.000Z',
      prizes: [{ id: 'prize-1', name: '奖品', quantity: 1, prizeType: 'PHYSICAL', winners: [{ nickname: '中奖者', uid: 12345, avatarUrl: 'https://cdn.example/a.png', prizeName: '奖品', tierName: '一等奖', wonAt: '2026-11-02T10:00:00.000Z', rewardStatus: 'REDEEMABLE', rewardAt: null, phone: 'must-not-map', address: 'must-not-map' }] }],
    }],
  }
  const { client } = mockClient([payload])
  const detail = await eventCenterApi.detail(drawn.id, client)
  assert.deepEqual(detail.lotteries[0]?.prizes[0]?.winners[0], {
    nickname: '中奖者', uid: 12345, avatarUrl: 'https://cdn.example/a.png', tierName: '一等奖', prizeName: '奖品',
    wonAt: '2026-11-02T10:00:00.000Z', rewardStatus: 'REDEEMABLE', rewardAt: null,
  })
  assert.equal('phone' in (detail.lotteries[0]?.prizes[0]?.winners[0] || {}), false)
  const screen = readFileSync(join(process.cwd(), 'app/event-center/[activityId].tsx'), 'utf8')
  assert.match(screen, /lottery\.status === 'DRAWN'.*lottery\.winnerCount/)
  assert.match(screen, /profileRouteForUid\(row\.uid\)/)
  assert.match(screen, /lottery\.prizes\.map/)
})

test('topic activities open their linked post from both lists and cannot enter ordinary registration', () => {
  const list = readFileSync(join(process.cwd(), 'app/event-center/index.tsx'), 'utf8')
  const detailScreen = readFileSync(join(process.cwd(), 'app/event-center/[activityId].tsx'), 'utf8')
  assert.match(list, /isTopicActivityType\(activity\.type\)/)
  assert.match(list, /topicActivityPostPath\(activity\)/)
  assert.match(detailScreen, /if \(isTopicActivityType\(activity\.type\)\)/)
  assert.match(detailScreen, /evaluateActivityRegistration/)
  assert.doesNotMatch(list, /eventCenterApi\.register/)
})

test('activity detail keeps older responses compatible when lottery data is absent', async () => {
  const { client } = mockClient([{ activity, questions: [], registration: null, isRegistered: false, registrationCount: 0, registrationState: 'AVAILABLE', canRegister: false }])
  assert.deepEqual((await eventCenterApi.detail(activity.id, client)).lotteries, [])
})

test('activity registration exposes the server-created linked material redemption and routes users to My Redemptions', async () => {
  const linkedMaterial = { id: 'gift-01', title: '活动纪念礼', coverImageUrl: 'https://cdn.example/gift.png', status: 'PUBLISHED', stockRemaining: 8 }
  const redemption = { id: 'order-activity-01', title: '活动纪念礼', coverImageUrl: 'https://cdn.example/gift.png', status: 'PENDING', redeemCode: 'server-issued-code', redeemedAt: null }
  const registration = { id: 'registration-material-01', status: 'ACTIVE', registeredAt: '2026-11-01T00:00:00.000Z', linkedMaterialRedemption: redemption }
  const { client } = mockClient([
    { activity: { ...activity, linkedMaterial }, questions: [], registration: null, isRegistered: false, registrationCount: 3, registrationState: 'AVAILABLE', canRegister: true },
    { ok: true, alreadyRegistered: false, isRegistered: true, registrationCount: 4, registrationState: 'AVAILABLE', registration },
  ])
  const detail = await eventCenterApi.detail(activity.id, client)
  assert.deepEqual(detail.activity.linkedMaterial, linkedMaterial)
  const result = await eventCenterApi.register(activity.id, {}, client)
  assert.equal(result.registration?.linkedMaterialRedemption?.id, redemption.id)
  assert.equal(result.registration?.linkedMaterialRedemption?.redeemCode, 'server-issued-code')
  const screen = readFileSync(join(process.cwd(), 'app/event-center/[activityId].tsx'), 'utf8')
  assert.match(screen, /活动物料.*已加入我的兑换/)
  assert.match(screen, /RemoteImage[^\n]*linkedMaterial\.coverImageUrl/)
  assert.match(screen, /router\.push\('\/material-redemptions\/me'\)/)
})

test('My Redemptions discards stale account responses and clears the previous account view on switch', () => {
  const screen = readFileSync(join(process.cwd(), 'app/material-redemptions/me.tsx'), 'utf8')
  assert.match(screen, /authReady && authStatus === 'authenticated'/)
  assert.match(screen, /if \(!canLoadAccountData\)/)
  assert.match(screen, /登录后可查看兑换记录/)
  assert.match(screen, /requestedGeneration === sessionGenerationRef\.current/)
  assert.match(screen, /requestId === requestSequence\.current/)
  assert.match(screen, /setOrders\(\[\]\)/)
  assert.match(screen, /return \(\) => \{ requestSequence\.current \+= 1 \}/)
})

test('dedicated event center route leaves the topic activity route intact', () => {
  assert.equal(ECENTER_NATIVE_ROUTES.ACTIVITY_CENTER, '/event-center')
  assert.equal(ECENTER_NATIVE_ROUTES.STICKERS, '/stickers')
  const topicRoute = readFileSync(join(process.cwd(), 'app/activities/index.tsx'), 'utf8')
  const eventRoute = readFileSync(join(process.cwd(), 'app/event-center/index.tsx'), 'utf8')
  const eventDetail = readFileSync(join(process.cwd(), 'app/event-center/[activityId].tsx'), 'utf8')
  const stickerRoute = readFileSync(join(process.cwd(), 'src/components/StickerMarketPanel.tsx'), 'utf8')
  assert.match(topicRoute, /话题活动/)
  assert.match(eventRoute, /eventCenterApi\.list/)
  assert.match(eventRoute, /eventCenterApi\.mine/)
  assert.match(eventDetail, /activity\.verificationMode === 'QR' && registration\.verificationToken/)
  assert.match(eventDetail, /QRCode value=\{activityCheckinUrl\(registration\.verificationToken\)\}/)
  assert.match(eventDetail, /detail\.lotteries\.map/)
  assert.match(stickerRoute, /stickersApi\.list/)
  assert.match(stickerRoute, /stickersApi\.add/)
  assert.doesNotMatch(stickerRoute, /购买成功|支付成功|price\s*:/)
})

test('activity list invalidates prior accounts and guards concurrent pagination', () => {
  const screen = readFileSync(join(process.cwd(), 'app/event-center/index.tsx'), 'utf8')
  assert.match(screen, /nextPage > 1 && loadInFlight\.current/)
  assert.match(screen, /\[load, sessionGeneration\]/)
})


test('registration sources advance independently and finished source is not fetched again', async () => {
  const ordinary = { registrations: [], page: 1, pageSize: 20, total: 0, hasMore: false }
  const topic = { participations: [], page: 1, pageSize: 20, total: 21, hasMore: true }
  const first = mockClient([ordinary, topic])
  const result = await eventCenterApi.mine({ sources: { ordinary: 1, topic: 1 } }, first.client)
  assert.deepEqual(result.nextSources, { ordinary: null, topic: 2 })
  assert.equal(result.total, null)
  const second = mockClient([{ participations: [], page: 2, pageSize: 20, total: 21, hasMore: false }])
  const next = await eventCenterApi.mine({ page: 2, sources: result.nextSources }, second.client)
  assert.deepEqual(second.calls.map((call) => call.path), ['/api/activities/me/topic-participations?page=2&pageSize=20'])
  assert.deepEqual(next.nextSources, { ordinary: null, topic: null })
  assert.equal(next.hasMore, false)
})

test('a failed source retains its page while a successful source continues', async () => {
  const client = { get: async (path: string, _options: unknown, parse?: (value: unknown) => unknown) => {
    if (path.includes('topic-participations')) throw new Error('network')
    const value = { registrations: [{ activity, registration: { id: 'ordinary-success', status: 'ACTIVE' } }], page: 1, pageSize: 20, total: 1, hasMore: false }
    return parse ? parse(value) : value
  } } as unknown as ApiClient
  const result = await eventCenterApi.mine({ sources: { ordinary: 1, topic: 1 } }, client)
  assert.deepEqual(result.registrations.map((row) => row.activity.id), [activity.id])
  assert.equal(result.partialFailure, true)
  assert.equal(result.hasMore, true)
  assert.deepEqual(result.nextSources, { ordinary: null, topic: 1 })
})

test('both failed registration sources report an error', async () => {
  const client = { get: async () => { throw new Error('network') } } as unknown as ApiClient
  await assert.rejects(eventCenterApi.mine({ sources: { ordinary: 1, topic: 1 } }, client), /network/)
})


test('ordinary registration pages continue after topic source finishes', async () => {
  const first = mockClient([
    { registrations: [], page: 1, pageSize: 20, total: 21, hasMore: true },
    { participations: [], page: 1, pageSize: 20, total: 0, hasMore: false },
  ])
  const result = await eventCenterApi.mine({ sources: { ordinary: 1, topic: 1 } }, first.client)
  assert.deepEqual(result.nextSources, { ordinary: 2, topic: null })
  const second = mockClient([{ registrations: [], page: 2, pageSize: 20, total: 21, hasMore: false }])
  const next = await eventCenterApi.mine({ page: 2, sources: result.nextSources }, second.client)
  assert.deepEqual(second.calls.map((call) => call.path), ['/api/activities/me/registrations?page=2&pageSize=20'])
  assert.equal(next.hasMore, false)
  const finished = mockClient([])
  const empty = await eventCenterApi.mine({ sources: { ordinary: null, topic: null } }, finished.client)
  assert.equal(finished.calls.length, 0)
  assert.equal(empty.hasMore, false)
})


test('failed ordinary source retries its exact page while topic progress is retained', async () => {
  const topicActivity = { ...activity, id: 'topic-retry', type: 'TOPIC_ACTIVITY' }
  const topic = { participations: [{ activity: topicActivity, approvedSubmissionCount: 1, countedInActivity: true }], page: 2, pageSize: 20, total: 40, hasMore: true }
  const client = { get: async (path: string, _options: unknown, parse?: (value: unknown) => unknown) => {
    if (path.includes('/registrations')) throw new Error('network')
    return parse ? parse(topic) : topic
  } } as unknown as ApiClient
  const result = await eventCenterApi.mine({ page: 3, sources: { ordinary: 3, topic: 2 } }, client)
  assert.deepEqual(result.registrations.map((row) => row.activity.id), ['topic-retry'])
  assert.deepEqual(result.nextSources, { ordinary: 3, topic: 3 })
  assert.equal(result.partialFailure, true)
})

test('activity screens protect focus and duplicate mutations across account changes', () => {
  const list = readFileSync(join(process.cwd(), 'app/event-center/index.tsx'), 'utf8')
  const detail = readFileSync(join(process.cwd(), 'app/event-center/[activityId].tsx'), 'utf8')
  assert.match(list, /useFocusEffect\(useCallback/)
  assert.match(list, /重试未完成的记录/)
  assert.match(detail, /operationInFlight\.current/)
  assert.match(detail, /confirmationGeneration === operationGeneration\.current/)
  assert.match(detail, /generation !== operationGeneration\.current/)
  assert.match(detail, /await load\(\)/)
})


test('malformed topic activity keeps ordinary data and retries only topic page', async () => {
  const ordinary = { registrations: [{ activity, registration: { id: 'registration-01', status: 'ACTIVE' } }], page: 1, pageSize: 20, total: 1, hasMore: false }
  const topic = { participations: [{ activity: null, approvedSubmissionCount: 1, countedInActivity: true }], page: 1, pageSize: 20, total: 1, hasMore: false }
  const { client } = mockClient([ordinary, topic])
  const result = await eventCenterApi.mine({ sources: { ordinary: 1, topic: 1 } }, client)
  assert.deepEqual(result.registrations.map((row) => row.activity.id), [activity.id])
  assert.equal(result.partialFailure, true)
  assert.deepEqual(result.nextSources, { ordinary: null, topic: 1 })
})


test('undrawn or unverifiable winner pages reject winner data and never render it', async () => {
  for (const status of ['SCHEDULED', 'RESULTS_UNAVAILABLE']) {
    const invalid = mockClient([{ status, winners: [{ nickname: 'x', prizeName: 'y' }], page: 1, pageSize: 20, total: 1, totalPages: 1 }])
    await assert.rejects(eventCenterApi.publicWinners('activity-01', 'lottery-01', 1, 20, invalid.client))
    const valid = mockClient([{ status, winners: [], page: 1, pageSize: 20, total: 0, totalPages: 0 }])
    const result = await eventCenterApi.publicWinners('activity-01', 'lottery-01', 1, 20, valid.client)
    assert.equal(result.status, status)
    assert.deepEqual(result.winners, [])
  }
  const screen = readFileSync(join(process.cwd(), 'app/event-center/[activityId].tsx'), 'utf8')
  assert.match(screen, /result\?\.status === 'DRAWN' \? result\.winners\.map/)
  assert.match(screen, /lottery\.status === 'DRAWN' && lottery\.winner/)
})
