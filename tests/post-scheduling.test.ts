import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import type { ApiClient } from '@/src/api/client'
import { phase4Api } from '@/src/api/phase4'
import { defaultPostScheduleLocal, getPostScheduleDateChoices, parsePostScheduleLocal, postPublishModePayload, updatePostScheduleDate, updatePostScheduleTime, validatePostSchedule } from '@/src/lib/post-scheduling'
import { emptyRichContent } from '@/src/lib/rich-content-editor'

test('Shanghai wall-clock scheduling is independent of the device timezone and rejects invalid dates', () => {
  const parsed = parsePostScheduleLocal('2026-11-09T09:30')
  assert.ok(parsed)
  assert.equal(parsed.toISOString(), '2026-11-09T01:30:00.000Z')
  assert.equal(parsePostScheduleLocal('2026-02-29T09:30'), null)
  assert.equal(parsePostScheduleLocal('2026-11-09 09:30'), null)
})

test('scheduled posts enforce lead time and Web calendar-day permissions', () => {
  const now = new Date('2026-11-09T00:00:00.000Z') // 08:00 Asia/Shanghai
  assert.deepEqual(validatePostSchedule('2026-11-09T08:29', false, now), { scheduledAt: null, error: 'TOO_SOON' })
  assert.deepEqual(validatePostSchedule('2026-11-09T08:30', false, now), { scheduledAt: '2026-11-09T00:30:00.000Z', error: null })
  assert.equal(validatePostSchedule('2026-11-10T09:00', false, now).error, 'NEXT_DAY_FORBIDDEN')
  assert.equal(validatePostSchedule('2026-11-10T09:00', true, now).error, null)
  assert.equal(validatePostSchedule('2026-11-11T09:00', true, now).error, 'TOO_FAR')
})

test('date and time selection preserves Shanghai wall-clock values and server scheduling limits', () => {
  const now = new Date('2026-11-09T00:00:00.000Z')
  assert.deepEqual(getPostScheduleDateChoices(false, now), [{ value: '2026-11-09', label: '今天' }])
  assert.deepEqual(getPostScheduleDateChoices(true, now), [
    { value: '2026-11-09', label: '今天' },
    { value: '2026-11-10', label: '明天' },
  ])
  assert.equal(updatePostScheduleDate('2026-11-09T09:37', '2026-11-10'), '2026-11-10T09:37')
  assert.equal(updatePostScheduleTime('2026-11-10T09:37', '14:05'), '2026-11-10T14:05')
  assert.equal(validatePostSchedule(updatePostScheduleTime(updatePostScheduleDate('2026-11-09T09:37', '2026-11-10'), '14:05'), false, now).error, 'NEXT_DAY_FORBIDDEN')
  assert.equal(validatePostSchedule('2026-11-10T14:05', true, now).error, null)
})

test('immediate, scheduled, and expiry semantics remain independent', () => {
  assert.deepEqual(postPublishModePayload('IMMEDIATE', '', null, false, new Date('2026-11-09T00:00:00Z')), { publishMode: 'IMMEDIATE' })
  assert.deepEqual(postPublishModePayload('IMMEDIATE', '', 'TODAY', false, new Date('2026-11-09T00:00:00Z')), { publishMode: 'IMMEDIATE', expiryType: 'TODAY' })
  assert.deepEqual(postPublishModePayload('SCHEDULED', '2026-11-09T09:00', null, false, new Date('2026-11-09T00:00:00Z')), { publishMode: 'SCHEDULED', scheduledPublishAt: '2026-11-09T01:00:00.000Z' })
  assert.deepEqual(postPublishModePayload('SCHEDULED', '2026-11-09T09:00', 'DAYS_3', false, new Date('2026-11-09T00:00:00Z')), { publishMode: 'SCHEDULED', scheduledPublishAt: '2026-11-09T01:00:00.000Z', expiryType: 'DAYS_3' })
  assert.match(defaultPostScheduleLocal(new Date('2026-11-09T00:00:00Z')), /^2026-11-09T08:/)
})

test('post editor keeps schedule choices out of old draft hydration and preserves distinct Web fields', () => {
  const screen = readFileSync(join(process.cwd(), 'app/create-post.tsx'), 'utf8')
  assert.match(screen, /postPublishModePayload\(publishMode/)
  assert.match(screen, /setPublishMode\(mode\)/)
  assert.doesNotMatch(screen, /setExpiryType\(draft\.expiryType/)
  assert.doesNotMatch(screen, /setPublishMode\(draft\./)
  assert.match(screen, /setExpiryType\(value\)/)
  assert.match(screen, /发布时间日期/)
  assert.match(screen, /选择计划发布时间/)
  assert.match(screen, /Modal visible=\{scheduleTimePickerVisible\}/)
  assert.match(screen, /router\.replace\('\/scheduled-posts'\)/)
  const schedule = readFileSync(join(process.cwd(), 'src/lib/post-scheduling.ts'), 'utf8')
  assert.match(schedule, /publishMode: 'SCHEDULED'/)
  assert.match(schedule, /scheduledPublishAt: validation\.scheduledAt/)
})

test('scheduled post list and cancellation use authenticated existing post API paths', async () => {
  const calls: { method: string; path: string; options?: unknown; body?: unknown }[] = []
  const client = {
    get: async (path: string, options: unknown) => { calls.push({ method: 'GET', path, options }); return { posts: [], page: 2, pageSize: 20, total: 21, hasMore: true } },
    post: async (path: string, body: unknown, options: unknown) => { calls.push({ method: 'POST', path, body, options }); return { post: { id: 'scheduled-post' }, detailUrl: '', moderationStatus: 'APPROVED', publicationStatus: 'SCHEDULED', scheduledPublishAt: '2026-11-09T01:00:00Z', message: '已提交' } },
    request: async (path: string, options: unknown) => { calls.push({ method: 'REQUEST', path, options }); return { post: { id: 'scheduled-post', publicationStatus: 'CANCELLED', scheduledPublishAt: null }, message: '已取消' } },
  } as unknown as ApiClient
  await phase4Api.createPost({ boardId: 'board', title: '标题', content: '正文至少五字', richContent: emptyRichContent(), publishMode: 'SCHEDULED', scheduledPublishAt: '2026-11-09T01:00:00.000Z' }, client)
  const listed = await phase4Api.scheduledPosts(2, 20, client)
  assert.equal(listed.hasMore, true)
  await phase4Api.cancelScheduledPost('post/id', client)
  assert.equal(calls[0]?.path, '/api/posts')
  assert.equal((calls[0]?.options as { authenticated?: boolean }).authenticated, true)
  assert.equal(calls[1]?.path, '/api/posts/scheduled?page=2&pageSize=20')
  assert.equal(calls[2]?.path, '/api/posts/post%2Fid/schedule')
  assert.equal((calls[2]?.options as { method?: string }).method, 'DELETE')
})

test('scheduled list reloads on focus and ignores stale cancellation responses', () => {
  const screen = readFileSync(join(process.cwd(), 'app/scheduled-posts.tsx'), 'utf8')
  assert.match(screen, /useFocusEffect\(useCallback/)
  assert.match(screen, /\[load, sessionGeneration, status\]/)
  assert.match(screen, /confirmationGeneration !== focusGeneration\.current \|\| cancelInFlight\.current/)
  assert.match(screen, /void load\(1, true\)/)
})
