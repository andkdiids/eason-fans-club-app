import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { ApiClient, ApiError } from '@/src/api/client'
import { activitiesApi } from '@/src/api/activities'
import { TopicActivityV2Api } from '@/src/api/topic-activity-v2'
import { activityStatusLabel, entryAction, entryProgress, togglePollChoice, topicActionMessage, topicErrorMessage, topicReviewLabel, validateTaskProof } from '@/src/lib/topic-activity-v2'
import type { TopicEntry, TopicTask, TopicV2View } from '@/src/types/topic-activity-v2'

const entry: TopicEntry = { id: 'entry-custom', platformKey: 'independent-platform', platformName: '活动配置的平台', title: '配置任务', instructions: '配置要求', materialRequirement: '证明材料', minImages: 1, maxImages: 2, points: 23, enabled: true, sortOrder: 0, startsAt: null, endsAt: null, allowResubmit: true }
function view(): TopicV2View {
  return { activity: { id: 'activity-fixture', title: '活动', status: 'PUBLISHED', startsAt: null, endsAt: null, activityPostId: null, allowImageAttachments: true }, program: null, entries: [entry],
    myProgress: { submissions: [], grants: [], testAttempts: [], pollVotes: [], remainingPlatformCount: 2, remainingPlatforms: [entry.platformKey], completedPlatforms: [], submittedCount: 0, approvedCount: 0, totalGrantedPoints: 0, fixedGrantedPoints: 0, platformGrantedPoints: 0, medal: null },
    availability: { activityStatus: 'ONGOING', entries: { [entry.id]: { canSubmit: true, code: null } }, poll: { canSubmit: true, code: null }, test: { canSubmit: true, code: null }, fixedReward: { canSubmit: true, code: null } } }
}
function task(status: TopicTask['status'], time = '2026-10-01T10:00:00Z'): TopicTask {
  return { id: status, rewardEntryId: entry.id, commentId: null, status, submittedAt: time, reviewedAt: null, rejectReason: status === 'REJECTED' ? '截图不完整' : null }
}
test('list/detail states follow the Server enum without a client clock', () => {
  assert.equal(activityStatusLabel('UPCOMING'), '即将开始')
  assert.equal(activityStatusLabel('ONGOING'), '进行中')
  assert.equal(activityStatusLabel('ENDED'), '已结束')
  assert.equal(activityStatusLabel('CANCELLED'), '已取消')
  assert.equal(activityStatusLabel('DRAFT'), '暂不可用')
})
for (const status of ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'] as const) test(`real ${status} submission survives progress mapping`, () => {
  const payload = view(); payload.myProgress!.submissions = [task(status)]
  assert.equal(entryProgress(payload, entry.id).status, status)
  assert.equal(entryProgress(payload, entry.id).submission?.rejectReason, status === 'REJECTED' ? '截图不完整' : null)
  assert.ok(!topicReviewLabel(status).includes(status))
})
test('a later rejection never conceals a prior approval or a paid grant', () => {
  const payload = view()
  payload.myProgress!.submissions = [task('REJECTED', '2026-10-02T10:00:00Z'), task('APPROVED')]
  assert.equal(entryProgress(payload, entry.id).status, 'APPROVED')
  payload.myProgress!.grants.push({ id: 'grant-one', rewardEntryId: entry.id, origin: 'PLATFORM', kind: 'POINTS', points: 23, badgeId: null, status: 'GRANTED', grantedAt: '2026-10-03T00:00:00Z' })
  assert.deepEqual({ status: entryProgress(payload, entry.id).status, points: entryProgress(payload, entry.id).points }, { status: 'GRANTED', points: 23 })
})
test('different platforms retain independent real submission states', () => {
  const payload = view()
  payload.myProgress!.submissions = [task('PENDING'), { ...task('REJECTED'), id: 'other', rewardEntryId: 'entry-two' }]
  assert.equal(entryProgress(payload, entry.id).status, 'PENDING')
  assert.equal(entryProgress(payload, 'entry-two').status, 'REJECTED')
})
test('missing candidate availability fails closed and does not infer eligibility locally', () => {
  const payload = view(); delete payload.availability
  assert.deepEqual(entryAction(payload, entry), { canSubmit: false, code: 'SERVER_UPDATE_REQUIRED' })
  assert.match(topicActionMessage(entryAction(payload, entry)), /服务待更新/)
})
for (const code of ['AUTH_REQUIRED', 'ACTIVITY_NOT_STARTED', 'ACTIVITY_ENDED', 'LIMIT_REACHED', 'RESUBMIT_NOT_ALLOWED', 'ALREADY_SUBMITTED']) test(`Server ${code} controls participation`, () => {
  const payload = view(); payload.availability!.entries[entry.id] = { canSubmit: false, code }
  assert.equal(entryAction(payload, entry).canSubmit, false)
  assert.ok(topicActionMessage(entryAction(payload, entry)).length > 0)
})
test('proof requirements use configured counts and reject duplicate screenshot references', () => {
  assert.match(validateTaskProof(entry, [], '')!, /1—2/)
  assert.equal(validateTaskProof(entry, ['asset-one'], '备注'), null)
  assert.match(validateTaskProof(entry, ['asset-one', 'asset-one'], '')!, /重复/)
  assert.match(validateTaskProof(entry, ['one', 'two', 'three'], '')!, /1—2/)
})
test('poll choices respect server-defined single/multi limits and can be undone', () => {
  assert.deepEqual(togglePollChoice(['one'], 'two', 'SINGLE', 1), ['two'])
  assert.deepEqual(togglePollChoice(['one'], 'two', 'MULTI', 1), ['one'])
  assert.deepEqual(togglePollChoice(['one'], 'two', 'MULTI', 2), ['one', 'two'])
  assert.deepEqual(togglePollChoice(['one'], 'one', 'MULTI', 2), [])
})
for (const status of [0, 401, 403, 404, 409, 422, 429, 500]) test(`HTTP ${status} produces an actionable error, never a false empty list`, () => {
  const message = topicErrorMessage(new ApiError(status, 'TEST_ERROR', '状态已变化'))
  assert.ok(message.length > 0); assert.doesNotMatch(message, /暂无活动/)
  if (status === 500) assert.doesNotMatch(message, /状态已变化/)
})
test('V2 API sends exact existing routes, bodies and shared authenticated options', async () => {
  const calls: { method: string; path: string; body?: unknown; options: unknown }[] = []
  const client = {
    get: async (path: string, options: unknown) => { calls.push({ method: 'GET', path, options }); return {} },
    post: async (path: string, body: unknown, options: unknown) => { calls.push({ method: 'POST', path, body, options }); return {} },
    put: async (path: string, body: unknown, options: unknown) => { calls.push({ method: 'PUT', path, body, options }); return { winner: { id: 'winner-one' } } },
  } as unknown as ApiClient
  const api = new TopicActivityV2Api(client)
  await api.view('activity-one'); await api.tasks('activity-one')
  await api.submit('activity-one', entry.id, ['proof-one'], '备注')
  await api.claimFixed('activity-one'); await api.poll('activity-one'); await api.vote('activity-one', ['choice-one'])
  await api.submitTest('activity-one', { question: 'choice' }, 'stable-request-key')
  await api.attempts('activity-one'); await api.lottery('activity-one'); await api.address('activity-one', 'winner-one')
  const address = { recipient: '测试收件人', phone: '00000000', province: '测试省', city: '测试市', district: '测试区', address: '测试地址', remark: '' }
  await api.saveAddress('activity-one', 'winner-one', address, true)
  await api.lottery('activity-one', 2, 25)
  assert.ok(calls.every((call) => (call.options as { authenticated: boolean }).authenticated === true))
  assert.equal(calls[2].path, '/api/activities/activity-one/v2/tasks')
  assert.deepEqual(calls[2].body, { rewardEntryId: entry.id, assetIds: ['proof-one'], remark: '备注' })
  assert.deepEqual(calls[6].body, { answers: { question: 'choice' }, requestKey: 'stable-request-key' })
  assert.equal(calls[10].method, 'PUT')
  assert.deepEqual(calls[10].body, { address, consent: true })
  assert.equal(calls[8].path, '/api/activities/activity-one/v2/lottery?page=1&pageSize=20')
  assert.equal(calls[11].path, '/api/activities/activity-one/v2/lottery?page=2&pageSize=25')
  const component = readFileSync('src/components/TopicActivityInteractive.tsx', 'utf8')
  assert.match(component, /api\.lottery\(activityId, winnerPage, 20\)/)
  assert.match(component, /lottery\.state === 'DRAWN'/)
  assert.match(component, /lottery\.winnerPage\.totalPages/)
})
test('proof upload reuses shared multipart client and transmits rewardEntryId, not a COS credential', async () => {
  let body: FormData | null = null
  const client = { post: async (_path: string, value: FormData, options: unknown) => { body = value; assert.deepEqual(options, { authenticated: true }); return { asset: { assetId: 'proof-one' } } } } as unknown as ApiClient
  await new TopicActivityV2Api(client).uploadProof('activity-one', entry.id, 'file:///fixture.jpg', 'fixture.jpg', 'image/jpeg')
  assert.equal((body! as FormData).get('activityId'), 'activity-one')
  assert.equal((body! as FormData).get('rewardEntryId'), entry.id)
  assert.equal((body! as FormData).get('purpose'), 'FORM_ANSWER')
})
test('anonymous view sends no Cookie or Authorization and preserves public Server contract', async () => {
  const original = globalThis.fetch; let init: RequestInit | undefined
  globalThis.fetch = async (_url, options) => { init = options; return Response.json(view()) }
  try {
    const payload = await new TopicActivityV2Api(new ApiClient('https://api.example.test')).view('activity-one')
    assert.equal(payload.activity.id, 'activity-fixture')
    assert.equal(init?.credentials, 'omit')
    assert.equal(new Headers(init?.headers).has('authorization'), false)
  } finally { globalThis.fetch = original }
})
test('a real shared-client 401 refresh retries the exact task once with the refreshed Bearer', async () => {
  const client = new ApiClient('https://api.example.test')
  let refreshes = 0
  client.configureAuthSession({
    getRefreshToken: async () => 'fixture-refresh', saveRefreshToken: async () => {}, clearRefreshToken: async () => {},
    refresh: async () => { refreshes++; return { accessToken: 'fixture-renewed', refreshToken: 'fixture-rotated', accessTokenExpiresAt: '2030-01-01', refreshTokenExpiresAt: '2030-01-02' } },
  })
  client.setAccessToken('fixture-expired')
  const original = globalThis.fetch
  const calls: { path: string; headers: Headers; body: unknown; credentials: unknown }[] = []
  globalThis.fetch = async (url, init) => {
    calls.push({ path: String(url), headers: new Headers(init?.headers), body: init?.body, credentials: init?.credentials })
    return calls.length === 1 ? Response.json({ code: 'UNAUTHENTICATED' }, { status: 401 }) : Response.json({ submission: task('PENDING') })
  }
  try {
    await new TopicActivityV2Api(client).submit('activity-one', entry.id, ['proof-one'], '')
    assert.equal(refreshes, 1); assert.equal(calls.length, 2)
    assert.equal(calls[0].path, calls[1].path); assert.equal(calls[0].body, calls[1].body)
    assert.equal(calls[1].headers.get('authorization'), 'Bearer fixture-renewed')
    assert.ok(calls.every((call) => call.credentials === 'omit'))
  } finally { globalThis.fetch = original }
})
for (const status of [403, 404, 409, 422, 429, 500]) test(`submission HTTP ${status} remains an error through the real ApiClient`, async () => {
  const original = globalThis.fetch
  globalThis.fetch = async () => Response.json({ message: '服务端拒绝提交', code: 'SUBMISSION_REJECTED' }, { status })
  try { await assert.rejects(new TopicActivityV2Api(new ApiClient('https://api.example.test')).submit('activity-one', entry.id, [], ''), (error: unknown) => error instanceof ApiError && error.status === status) }
  finally { globalThis.fetch = original }
})
test('malformed JSON, network failure, and malformed successful contract never become empty content', async () => {
  const original = globalThis.fetch; const api = new TopicActivityV2Api(new ApiClient('https://api.example.test'))
  try {
    globalThis.fetch = async () => new Response('<html>error</html>', { status: 200 })
    await assert.rejects(api.view('activity-one'), (error: unknown) => error instanceof ApiError && error.category === 'JSON_PARSE_ERROR')
    globalThis.fetch = async () => { throw new TypeError('Network request failed') }
    await assert.rejects(api.view('activity-one'), (error: unknown) => error instanceof ApiError && error.status === 0)
    globalThis.fetch = async () => Response.json({ entries: [] })
    await assert.rejects(api.view('activity-one'), (error: unknown) => error instanceof ApiError && error.code === 'TOPIC_V2_INVALID_RESPONSE')
  } finally { globalThis.fetch = original }
})
test('native routes preserve public browsing, account isolation and Server-owned eligibility', () => {
  const read = (path: string) => readFileSync(path, 'utf8')
  const list = read('app/activities/index.tsx'), detail = read('app/activities/[activityId].tsx'), section = read('src/components/TopicActivityV2Section.tsx')
  assert.match(list, /needsLogin/); assert.match(list, /setMine\(\[\]\)/); assert.match(list, /response\.hasMore/)
  assert.match(detail, /TopicActivityV2Section/); assert.match(detail, /canManage=\{false\}/)
  assert.match(section, /entryAction\(fresh, chosen\)/)
  assert.doesNotMatch(section, /Date\.now\(\)|\/api\/admin|balance.*increment|fetch\(/)
})

test('list, detail and participation malformed success responses fail safely at their existing API boundary', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async () => Response.json({ unexpected: true })
  try {
    for (const call of [() => activitiesApi.listTopics(), () => activitiesApi.detail('activity-one'), () => activitiesApi.mine()]) {
      await assert.rejects(call(), (error: unknown) => error instanceof ApiError && error.code === 'TOPIC_ACTIVITY_INVALID_RESPONSE')
    }
  } finally { globalThis.fetch = original }
})
