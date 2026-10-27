import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import type { ApiClient } from '@/src/api/client'
import { eventCenterApi } from '@/src/api/event-center'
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
const activity = { id: 'activity-0001', title: '真实活动', description: '服务端活动介绍', type: 'OFFLINE', status: 'PUBLISHED', displayStatus: 'UPCOMING', registrationFee: 12, signupCount: 3, startsAt: '2026-11-01T00:00:00.000Z' }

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
  const registration = { id: 'registration-0001', status: 'ACTIVE', registeredAt: '2026-10-20T00:00:00.000Z', verificationToken: 'private-own-token', paidRegistrationFee: 12 }
  const { client, calls } = mockClient([
    { activities: [activity], total: 1, page: 1, pageSize: 20, pageCount: 1 },
    { activity, questions: [{ id: 'question-01', title: '姓名', type: 'TEXT', required: true, options: [] }], registration, isRegistered: true, registrationCount: 3, registrationStatus: 'ACTIVE', registrationState: 'AVAILABLE', canRegister: false },
    { registrations: [{ activity, registration }], page: 1, pageSize: 20, total: 1, hasMore: false },
    { ok: true },
    { ok: true },
  ])
  assert.equal((await eventCenterApi.list({}, client)).activities[0]?.title, '真实活动')
  assert.equal((calls[0]!.options as { authenticated?: boolean }).authenticated, undefined)
  assert.equal((await eventCenterApi.detail(activity.id, client)).registration?.verificationToken, 'private-own-token')
  assert.equal((calls[1]!.options as { authenticated?: boolean }).authenticated, true)
  assert.equal((await eventCenterApi.mine({}, client)).registrations[0]?.registration.status, 'ACTIVE')
  assert.equal(calls[2]!.path, '/api/activities/me/registrations?page=1&pageSize=20')
  await eventCenterApi.register(activity.id, { 'question-01': '小明' }, client)
  assert.deepEqual(calls[3]!.body, { confirm: true, answers: { 'question-01': '小明' } })
  await eventCenterApi.cancelRegistration(activity.id, client)
  assert.match(calls[4]!.path, /\/register\/cancel$/)
})

test('dedicated event center route leaves the topic activity route intact', () => {
  assert.equal(ECENTER_NATIVE_ROUTES.ACTIVITY_CENTER, '/event-center')
  assert.equal(ECENTER_NATIVE_ROUTES.STICKERS, '/stickers')
  const topicRoute = readFileSync(join(process.cwd(), 'app/activities/index.tsx'), 'utf8')
  const eventRoute = readFileSync(join(process.cwd(), 'app/event-center/index.tsx'), 'utf8')
  const stickerRoute = readFileSync(join(process.cwd(), 'app/stickers/index.tsx'), 'utf8')
  assert.match(topicRoute, /话题活动/)
  assert.match(eventRoute, /eventCenterApi\.list/)
  assert.match(eventRoute, /eventCenterApi\.mine/)
  assert.match(stickerRoute, /stickersApi\.list/)
  assert.match(stickerRoute, /stickersApi\.add/)
  assert.doesNotMatch(stickerRoute, /购买成功|支付成功|price\s*:/)
})
