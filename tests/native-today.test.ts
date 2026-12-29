import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { apiClient } from '@/src/api/client'
import { todayApi } from '@/src/api/today'
import { archiveCurrentYear, archiveDateKey, archiveDateSuggestion, archiveDaysInMonth, archivePath, archiveShiftDay, beijingArchiveToday, groupTodayArchive, nativeTodayTarget, normalizeTodayArchive, normalizeTodayReceipt, normalizeTodayUpload, TODAY_IMAGE_MAX_FILE_SIZE, TODAY_TYPE_LABELS, todayImageSelectionError, validTodayDate, validateTodayContribution } from '@/src/features/today/model'

const event = { id: 'auto-album-album1', date: '2003-02-28', year: 2003, month: 2, day: 28, type: 'ALBUM', title: 'Synthetic archive', content: 'Synthetic public information', imageUrl: 'https://fixture.invalid/image', previewImageUrl: 'https://fixture.invalid/card', originalImageUrl: 'https://fixture.invalid/original', source: 'AUTO', reference: 'EasMusic', status: 'APPROVED', href: '/music/album/album1' }
const selected = { month: 2, day: 28 }
const draft = { date: '2003-02-28', type: 'CUSTOM' as const, title: ' 合成档案 ', content: '这是一份离线合成测试内容。 ', reference: ' 合成来源 ' }
const payload = { date: selected, canSubmit: true, events: [event] }
const read = (path: string) => readFileSync(path, 'utf8')

test('Beijing archive date selector includes leap day, wraps year and preserves date-only values', () => {
  assert.equal(archivePath({ month: 2, day: 29 }), '/api/today?archive=1&date=2000-02-29')
  assert.equal(archiveDateKey({ month: 1, day: 1 }), '2000-01-01')
  assert.equal(archiveDaysInMonth(2), 29)
  assert.deepEqual(archiveShiftDay({ month: 2, day: 28 }, 1), { month: 2, day: 29 })
  assert.deepEqual(archiveShiftDay({ month: 2, day: 29 }, 1), { month: 3, day: 1 })
  assert.deepEqual(archiveShiftDay({ month: 1, day: 1 }, -1), { month: 12, day: 31 })
  assert.deepEqual(archiveShiftDay({ month: 12, day: 31 }, 1), { month: 1, day: 1 })
  assert.deepEqual(beijingArchiveToday(new Date('2026-12-31T16:00:00Z')), { month: 1, day: 1 })
  assert.equal(archiveCurrentYear(new Date('2026-12-31T16:00:00Z')), 2027)
  assert.equal(archiveDateSuggestion({ month: 2, day: 29 }, new Date('2026-12-31T16:00:00Z')), '')
  assert.equal(validTodayDate('2003-02-29'), false)
  assert.equal(validTodayDate('2000-02-29'), true)
  assert.equal(validTodayDate('1899-12-31'), false)
  assert.throws(() => archiveDateKey({ month: 4, day: 31 }))
})

test('archive contains only server-approved, exact-date events grouped newest first, with image variants retained', () => {
  const later = { ...event, id: 'manual-later', date: '2020-02-28', year: 2020, type: 'AWARD', source: 'ADMIN', href: null }
  const archive = normalizeTodayArchive({ ...payload, events: [event, later] }, selected)
  assert.deepEqual(archive.events.map(item => item.id), ['manual-later', 'auto-album-album1'])
  assert.deepEqual(groupTodayArchive(archive.events).map(section => section.year), [2020, 2003])
  assert.equal(archive.events[1]?.previewImageUrl, event.previewImageUrl)
  assert.equal(archive.events[1]?.originalImageUrl, event.originalImageUrl)
  for (const invalid of [{ ...event, status: 'PENDING' }, { ...event, status: 'REJECTED' }, { ...event, month: 3 }, { ...event, date: '2020-02-28' }]) assert.throws(() => normalizeTodayArchive({ ...payload, events: [invalid] }, selected))
  assert.throws(() => normalizeTodayArchive({ ...payload, events: [event, event] }, selected))
  assert.throws(() => normalizeTodayArchive({ ...payload, date: { month: 3, day: 28 } }, selected))
  assert.throws(() => normalizeTodayArchive({ date: selected, events: [] }, selected))
  assert.equal(normalizeTodayArchive({ ...payload, canSubmit: false }, selected).canSubmit, false)
})

test('published automatic album and concert IDs translate to actual Native detail routes only', () => {
  const archive = normalizeTodayArchive(payload, selected)
  const album = archive.events[0]!
  assert.deepEqual(nativeTodayTarget(album), { kind: 'album', id: 'album1' })
  assert.deepEqual(nativeTodayTarget({ ...album, id: 'auto-concert-concert1', type: 'CONCERT', href: '/music/live/tours/Fixture/CITY/2003-02-28' }), { kind: 'concert', id: 'concert1' })
  assert.equal(nativeTodayTarget({ ...album, source: 'ADMIN' }), null)
  assert.equal(nativeTodayTarget({ ...album, href: '/music/album/another' }), null)
  assert.equal(nativeTodayTarget({ ...album, href: 'https://external.invalid/' }), null)
  assert.equal(nativeTodayTarget({ ...album, href: null }), null)
  const screen = read('app/today.tsx')
  assert.match(screen, /pathname: '\/easmusic\/album\/\[albumId\]'/)
  assert.match(screen, /pathname: '\/easmusic\/concert\/\[concertId\]'/)
})

test('contribution form preserves real Web types, valid limits and server-only moderation receipt', () => {
  assert.equal(Object.keys(TODAY_TYPE_LABELS).length, 11)
  assert.deepEqual(validateTodayContribution(draft), { ...draft, title: '合成档案', content: '这是一份离线合成测试内容。', reference: '合成来源' })
  assert.throws(() => validateTodayContribution({ ...draft, date: '2003-02-31' }))
  assert.throws(() => validateTodayContribution({ ...draft, title: '短' }))
  assert.throws(() => validateTodayContribution({ ...draft, content: '四个文字' }))
  assert.throws(() => validateTodayContribution({ ...draft, reference: 'A'.repeat(501) }))
  assert.equal(normalizeTodayReceipt({ event: { id: 'fixture', title: '合成', status: 'PENDING' }, message: 'fake approval' }).message, '今日内容已提交，等待管理员审核')
  assert.equal(normalizeTodayReceipt({ event: { id: 'fixture', title: '合成', status: 'APPROVED' } }).message, '今日内容已提交并直接发布')
  assert.throws(() => normalizeTodayReceipt({ event: { id: 'fixture', status: 'REJECTED' } }))
})

test('image policy follows the ordinary Web uploader, keeps original PNG/GIF, and rejects unsupported files', () => {
  for (const mime of ['image/jpeg','image/png','image/webp','image/gif']) assert.equal(todayImageSelectionError(mime, TODAY_IMAGE_MAX_FILE_SIZE), null)
  assert.match(todayImageSelectionError('image/heic', 128) ?? '', /支持/)
  assert.match(todayImageSelectionError('image/gif', TODAY_IMAGE_MAX_FILE_SIZE + 1) ?? '', /10MB/)
  assert.ok(todayImageSelectionError('image/png', 0))
  assert.throws(() => normalizeTodayUpload({ url: 'file:///unsafe' }))
  assert.equal(normalizeTodayUpload({ url: '/cos/today/fixture/id/source.webp' }), '/cos/today/fixture/id/source.webp')
  const ui = read('src/features/today/TodayContributionModal.tsx'), api = read('src/api/today.ts')
  assert.match(ui, /quality: 1/)
  assert.match(ui, /new File\(asset\.uri\)\.size/)
  assert.match(api, /appendNativeMultipartFile\(form, 'file', selection\.uri, selection\.name, selection\.mimeType\)/)
  assert.doesNotMatch(ui, /ImageManipulator|compress\s*:/)
})

test('actual Native adapter uses authenticated archive date and exact POST, never invents publication state', async () => {
  const originalFetch = globalThis.fetch
  const calls: { path: string; method: string | undefined; token: string | null; body: unknown }[] = []
  apiClient.configureAuthSession({ getRefreshToken: async () => null, saveRefreshToken: async () => undefined, clearRefreshToken: async () => undefined, refresh: async () => { throw Error('unexpected refresh') } })
  apiClient.setAccessToken('fixture-auth-token')
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input)), method = init?.method
    calls.push({ path: url.pathname + url.search, method, token: new Headers(init?.headers).get('authorization'), body: typeof init?.body === 'string' ? JSON.parse(init.body) : null })
    return new Response(JSON.stringify(method === 'POST' ? { event: { id: 'fixture', title: '合成档案', status: 'PENDING' } } : payload), { status: method === 'POST' ? 201 : 200, headers: { 'Content-Type': 'application/json' } })
  }
  try {
    const archive = await todayApi.archive(selected)
    assert.equal(archive.events.length, 1)
    const result = await todayApi.submit(draft, '/cos/today/user/fixture/source.webp')
    assert.equal(result.event.status, 'PENDING')
    assert.deepEqual(calls, [
      { path: '/api/today?archive=1&date=2000-02-28', method: 'GET', token: 'Bearer fixture-auth-token', body: null },
      { path: '/api/today', method: 'POST', token: 'Bearer fixture-auth-token', body: { ...validateTodayContribution(draft), imageUrl: '/cos/today/user/fixture/source.webp' } },
    ])
    await assert.rejects(() => todayApi.archive({ month: 3, day: 1 }), /历史档案暂时无法读取/)
  } finally { globalThis.fetch = originalFetch; apiClient.setAccessToken(null) }
})

test('native screen uses virtualized timeline, account fences and distinct review confirmation', () => {
  const screen = read('app/today.tsx'), modal = read('src/features/today/TodayContributionModal.tsx')
  assert.match(screen, /<SectionList/)
  assert.match(screen, /stickySectionHeadersEnabled/)
  assert.match(screen, /id === epoch\.current && isCurrent\(\)/)
  assert.match(screen, /archive\?\.canSubmit/)
  assert.match(screen, /result\.event\.status === 'APPROVED'/)
  assert.match(modal, /apiClient\.getSessionGeneration\(\) === ownerGeneration/)
  assert.match(modal, /lock\.current = true/)
  assert.match(modal, /if \(!isCurrent\(\)\) return[\s\S]*todayApi\.submit/)
  assert.match(modal, /已有|再次提交可能重复|避免重复投稿/)
  assert.doesNotMatch(modal, /await todayApi\.submit[\s\S]*await todayApi\.submit/)
})
