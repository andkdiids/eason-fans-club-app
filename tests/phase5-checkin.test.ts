import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { ApiError } from '../src/api/client'
import { normalizeCheckinDetail, normalizeCheckinHistory, normalizeCheckinMutation, normalizeCheckinStatus, normalizePointsHistory, normalizePrescriptionHistory, normalizePrescriptionStatus } from '../src/lib/phase5-contracts'
import { buildCalendarWeeks } from '../src/lib/calendar'
import { CHECKIN_CUSTOM_MOOD_EMOJIS, CHECKIN_MOOD_OPTIONS, CHECKIN_QUICK_MOOD_EMOJIS, countCustomMoodGraphemes, CUSTOM_MOOD_MAX_GRAPHEMES, formatCheckinMood, validateCustomMoodInput } from '../src/lib/checkin-mood'
import { CHECKIN_MESSAGE_MAX_LENGTH } from '../src/lib/checkin-contract'
import { checkinMutationCompleted, isMutationRecoveryCandidate, prescriptionMutationCompleted } from '../src/lib/mutation-recovery'

const source = (relativePath: string) => readFileSync(join(process.cwd(), relativePath), 'utf8')

test('check-in status preserves the server date, state, reward, and streak', () => {
  const status = normalizeCheckinStatus({
    checkedToday: true,
    todayValue: '2026-09-21',
    points: 88,
    currentStreak: 4,
    longestStreak: 12,
    todayCheckIn: { id: 'checkin-1', checkDate: '2026-09-21', points: 5, streakDay: 4 },
  })
  assert.equal(status.checkedToday, true)
  assert.equal(status.todayValue, '2026-09-21')
  assert.equal(status.todayCheckIn?.points, 5)
  assert.equal(status.currentStreak, 4)
  assert.equal(status.points, 88)
})

test('checked-in status keeps the server message and hides the local form', () => {
  const status = normalizeCheckinStatus({
    checkedToday: true,
    todayCheckIn: { id: 'checkin-1', mood: 'happy', moodType: 'PRESET', message: '今天也要开心', points: 5 },
  })
  const screen = source('app/checkin.tsx')
  assert.equal(status.todayCheckIn?.message, '今天也要开心')
  assert.match(screen, /checkin\.checkedToday && checkin\.todayCheckIn \? <View style=\{\[styles\.completedMessage/)
  assert.match(screen, /checkin\.todayCheckIn\.message\?\.trim\(\) \|\| '今天没有留下留言'/)
  assert.match(screen, /!checkin\.checkedToday \? <>/)
  assert.doesNotMatch(screen, /disabled=\{checkinPending \|\| checkin\.checkedToday\}/)
})

test('duplicate check-in mutation keeps the existing server record', () => {
  const result = normalizeCheckinMutation({
    created: false,
    checkedToday: true,
    todayValue: '2026-09-21',
    gainedPoints: 0,
    points: 88,
    todayCheckIn: { id: 'checkin-1', checkDate: '2026-09-21', points: 5 },
  })
  assert.equal(result.created, false)
  assert.equal(result.gainedPoints, 0)
  assert.equal(result.todayCheckIn?.points, 5)
  assert.equal(checkinMutationCompleted(result), true)
})

test('check-in mood options and display values follow the Web contract', () => {
  assert.deepEqual(CHECKIN_MOOD_OPTIONS.map((option) => option.key), ['happy', 'blessed', 'calm', 'crying', 'tired', 'annoyed', 'sick', 'missing', 'looping', 'fulfilled'])
  assert.equal(formatCheckinMood({ mood: 'happy', moodType: 'PRESET' }), '😀 开心')
  assert.equal(formatCheckinMood({ moodType: 'CUSTOM', moodEmoji: '🌙', moodText: '今晚很安静' }), '🌙 今晚很安静')
})

test('custom mood validation follows the Web emoji and grapheme contract', () => {
  assert.equal(CHECKIN_CUSTOM_MOOD_EMOJIS.includes('🌙'), true)
  assert.equal(CUSTOM_MOOD_MAX_GRAPHEMES, 7)
  assert.equal(CHECKIN_MESSAGE_MAX_LENGTH, 300)
  assert.deepEqual(validateCustomMoodInput('🌙', ' 今晚很安静 '), { ok: true, emoji: '🌙', text: '今晚很安静' })
  assert.equal(validateCustomMoodInput('🦖', '心情').ok, false)
  assert.equal(validateCustomMoodInput('🌙', '').ok, false)
  assert.equal(validateCustomMoodInput('🌙', '一二三四五六七八').ok, false)
  assert.equal(countCustomMoodGraphemes('今晚很安静'), 5)
  assert.deepEqual([...CHECKIN_QUICK_MOOD_EMOJIS], ['😀', '😭', '🥹', '😴', '😡'])
})

test('check-in custom mood, message payload, and detail DTO preserve the Web fields', () => {
  const api = source('src/api/checkin.ts')
  const screen = source('app/checkin.tsx')
  const detail = normalizeCheckinDetail({ record: { id: 'c1', dateKey: '2026-09-21', moodType: 'CUSTOM', moodEmoji: '🌙', moodText: '今晚很安静', message: '今天也要好好生活', points: 4 } })
  assert.match(api, /moodType: input\.moodType/)
  assert.match(api, /moodEmoji: input\.moodEmoji/)
  assert.match(api, /moodText: input\.moodText/)
  assert.match(api, /message: input\.message/)
  assert.match(screen, /validateCustomMoodInput/)
  assert.match(screen, /message: messageText/)
  assert.match(screen, /const current = await checkinApi\.status\(\)/)
  assert.match(screen, /value=\{customMoodEmoji \?\? ''\}/)
  assert.match(screen, /truncateCustomMoodText\(value, 1\)/)
  assert.match(screen, /CHECKIN_QUICK_MOOD_EMOJIS\.map/)
  assert.doesNotMatch(screen, /CHECKIN_CUSTOM_MOOD_EMOJIS\.map/)
  assert.match(screen, /selectedMoodType === 'PRESET' \? selectedMoodKey : null/)
  assert.equal(detail.record?.moodType, 'CUSTOM')
  assert.equal(detail.record?.moodText, '今晚很安静')
  assert.equal(detail.record?.message, '今天也要好好生活')
})

test('prescription envelope preserves server draw data without client randomness', () => {
  const status = normalizePrescriptionStatus({ ok: true, data: {
    todayDateKey: '2026-09-21',
    hasDrawn: true,
    remainingCount: 0,
    totalPoints: 31,
    draw: { id: 'draw-1', dateKey: '2026-09-21', points: 7, totalPoints: 31, lyric: { id: 'lyric-1', text: '歌词', songTitle: '歌曲', albumTitle: '专辑' } },
  }, error: null })
  assert.equal(status.hasDrawn, true)
  assert.equal(status.todayDateKey, '2026-09-21')
  assert.equal(status.draw?.points, 7)
  assert.equal(status.draw?.lyric?.songTitle, '歌曲')
  assert.equal(prescriptionMutationCompleted(status), true)
})

test('history adapters preserve server pagination and date filters', () => {
  const checkin = normalizeCheckinHistory({ year: 2026, month: 9, todayKey: '2026-09-21', currentYear: 2026, currentMonth: 9, earliestYear: 2025, records: [{ id: 'c1', dateKey: '2026-09-08', moodEmoji: '🙂' }] })
  const prescription = normalizePrescriptionHistory({ ok: true, data: { records: [{ id: 'p1', dateKey: '2026-09-08', points: 6, lyric: { text: '歌词', songTitle: '歌曲' } }], query: '', dateKey: '2026-09-08', pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2, hasPrevious: true, hasNext: false } } })
  assert.equal(checkin.todayKey, '2026-09-21')
  assert.equal(checkin.records[0]?.dateKey, '2026-09-08')
  assert.equal(prescription.records[0]?.lyric?.songTitle, '歌曲')
  assert.equal(prescription.pagination.page, 2)
  assert.equal(prescription.pagination.hasNext, false)
})

test('points history preserves the authoritative balance and negative entries', () => {
  const history = normalizePointsHistory({ ok: true, data: { currentBalance: 74, page: 1, pageSize: 20, total: 2, totalPages: 1, filter: { range: 'all', timezone: 'Asia/Shanghai' }, records: [{ id: 'fee-1', amount: -74, sourceLabel: '补签', description: '补签扣费' }] } })
  assert.equal(history.currentBalance, 74)
  assert.equal(history.records[0]?.amount, -74)
  assert.equal(history.filter.timezone, 'Asia/Shanghai')
})

test('mutation recovery only re-reads after transient or duplicate failures', () => {
  assert.equal(isMutationRecoveryCandidate(new ApiError(0, 'TIMEOUT', 'timeout')), true)
  assert.equal(isMutationRecoveryCandidate(new ApiError(500, 'SERVER', 'server')), true)
  assert.equal(isMutationRecoveryCandidate(new ApiError(401, 'UNAUTHORIZED', 'unauthorized')), false)
  assert.equal(isMutationRecoveryCandidate(new Error('offline')), false)
})

test('calendar uses server year/month and stable date keys', () => {
  const weeks = buildCalendarWeeks(2026, 9, [{ id: 'c1', dateKey: '2026-09-08', mood: null, moodType: null, moodEmoji: '🙂', moodText: null, type: 'NORMAL', hasMessage: false }])
  const cells = weeks.flat()
  assert.equal(cells.find((cell) => cell.dateKey === '2026-09-08')?.record?.id, 'c1')
  assert.equal(cells.some((cell) => cell.dateKey === '2026-09-21' && cell.inMonth), true)
})

test('Phase 5 adapters use the existing authenticated Bearer client and approved endpoints', () => {
  const checkin = source('src/api/checkin.ts')
  const prescription = source('src/api/prescription.ts')
  const points = source('src/api/points.ts')
  const pointsPath = source('src/lib/points-history-model.ts')
  const prescriptionScreen = source('app/daily-prescription.tsx')
  const screen = source('app/checkin.tsx')
  for (const implementation of [checkin, prescription, points]) assert.match(implementation, /authenticated: true/)
  for (const endpoint of ['/api/checkin', '/api/checkin/history', '/api/entertainment/daily-draw', '/api/entertainment/daily-draw/history', '/api/points/today', '/api/points/history']) assert.match(`${checkin}${prescription}${points}${pointsPath}`, new RegExp(endpoint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(screen, /checkinApi\.create\(\{/)
  assert.match(screen, /CHECKIN_MOOD_OPTIONS/)
  assert.match(screen, /selectedMoodType === 'CUSTOM' \? applyCustomMood\(\) : null/)
  assert.match(checkin, /moodKey: input\.moodKey/)
  assert.match(checkin, /moodType: input\.moodType/)
  assert.match(prescriptionScreen, /prescriptionApi\.draw\(\)/)
  assert.doesNotMatch(screen, /prescriptionApi|PrescriptionArtwork/)
  assert.match(screen, /checkinApi\.status\(\)/)
  assert.match(prescriptionScreen, /prescriptionApi\.status\(\)/)
  assert.doesNotMatch(prescriptionScreen, /checkinApi/)
  assert.doesNotMatch(`${screen}${prescriptionScreen}${checkin}${prescription}${points}${pointsPath}`, /Math\.random\(/)
  assert.doesNotMatch(`${screen}${prescriptionScreen}${checkin}${prescription}${points}${pointsPath}`, /AsyncStorage|PrismaClient|DATABASE_URL|COS_SECRET|SecretKey/)
})
