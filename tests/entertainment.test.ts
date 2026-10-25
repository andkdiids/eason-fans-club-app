import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { ApiClient, ApiError } from '../src/api/client'
import { buildAuthenticatedAudioSource, EntertainmentApi, unwrapEntertainmentResponse } from '../src/api/entertainment'
import { pauseAudio, replaceAudioSource } from '../src/lib/audio-player'
import type { ListenMode, ListenSession } from '../src/types/entertainment'

const root = process.cwd()
const source = (relativePath: string) => readFileSync(join(root, relativePath), 'utf8')

function session(mode: ListenMode = 'EASY'): ListenSession {
  return {
    id: 'session-1', mode, modeLabel: mode, status: 'IN_PROGRESS', score: 0, riskScore: 0, isValid: true,
    clientSessionToken: 'client-session-token', correctCount: 0, wrongCount: 0, currentStreak: 0, maxStreak: 0,
    livesRemaining: 3, maxWrongCount: 3, totalPlayCount: 0, currentPosition: 1, totalQuestions: null,
    expiresAt: '2099-01-01T00:00:00.000Z', pausedAt: null, completedAt: null,
    question: { publicId: 'question-1', questionAttemptToken: 'attempt-1', position: 1, playbackDurationSeconds: 7, maxPlayCount: 5, playCount: 0, remainingPlayCount: 5, answerMode: mode === 'EXPERT' ? 'INPUT' : 'CHOICE', options: mode === 'EXPERT' ? [] : [{ key: 'a', label: '歌曲 A' }], answerDeadlineAt: null, answerAvailableAt: null },
  }
}

test('entertainment response adapter unwraps the real envelope and rejects server errors', () => {
  assert.deepEqual(unwrapEntertainmentResponse({ ok: true, data: { value: 7 }, error: null }), { value: 7 })
  assert.throws(() => unwrapEntertainmentResponse({ ok: false, error: '不可用', code: 'NOPE' }), (error: unknown) => error instanceof ApiError && error.code === 'NOPE' && error.message === '不可用')
})

test('session creation supports exactly the four public modes and preserves resume responses', async () => {
  const client = new ApiClient('https://api.example.test')
  const api = new EntertainmentApi(client)
  const originalFetch = globalThis.fetch
  const modes: ListenMode[] = ['EASY', 'ADVANCED', 'HARD', 'EXPERT']
  const sentBodies: { mode: string; replacePausedSessionId?: string }[] = []
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { mode: string; replacePausedSessionId?: string }
    sentBodies.push(body)
    return new Response(JSON.stringify({ ok: true, data: { resumed: true, session: session(body.mode as ListenMode) }, error: null }), { status: 200 })
  }
  try {
    for (const mode of modes) assert.equal((await api.startSession(mode)).resumed, true)
    assert.deepEqual(sentBodies.map((body) => body.mode), modes)
    await api.startSession('EASY', { replacePausedSessionId: 'paused-session' })
    assert.equal(sentBodies.at(-1)?.replacePausedSessionId, 'paused-session')
  } finally { globalThis.fetch = originalFetch }
})

test('play and answer send server-issued session and question tokens', async () => {
  const client = new ApiClient('https://api.example.test')
  const api = new EntertainmentApi(client)
  const originalFetch = globalThis.fetch
  const bodies: Record<string, unknown>[] = []
  globalThis.fetch = async (input, init) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
    const isPlay = String(input).endsWith('/play')
    return new Response(JSON.stringify({ ok: true, data: isPlay ? { audioUrl: '/audio', durationSeconds: 7, playCount: 1, remainingPlayCount: 4, answerDeadlineAt: null, answerAvailableAt: null, expiresAt: '2099-01-01T00:00:00.000Z' } : { duplicate: false, correct: true, answerStatus: 'CORRECT', skipped: false, correctSongTitle: '歌曲 A', correctSongArtist: null, correctSongAlbumTitle: null, correctSongReleaseYear: null, correctSongDescription: null, awardedScore: 100, session: session(), ranks: null }, error: null }), { status: 200 })
  }
  try {
    await api.play(session())
    await api.answer(session(), { optionKey: 'a' })
    assert.equal(bodies[0].questionId, 'question-1')
    assert.equal(bodies[0].clientSessionToken, 'client-session-token')
    assert.match(String(bodies[0].requestKey), /^mobile-/)
    assert.equal(bodies[1].questionAttemptToken, 'attempt-1')
    assert.equal(bodies[1].optionKey, 'a')
  } finally { globalThis.fetch = originalFetch }
})

test('pause, resume, and abandon keep session control on the server', async () => {
  const client = new ApiClient('https://api.example.test')
  const api = new EntertainmentApi(client)
  const originalFetch = globalThis.fetch
  const paths: string[] = []
  globalThis.fetch = async (input) => {
    paths.push(String(input))
    const path = String(input)
    const payload = path.endsWith('/abandon')
      ? { ok: true, data: { id: 'session-1', status: 'ABANDONED' }, error: null }
      : { ok: true, data: { session: session() }, error: null }
    return new Response(JSON.stringify(payload), { status: 200 })
  }
  try {
    await api.pause('session-1')
    await api.resume('session-1')
    await api.abandon('session-1')
    assert.deepEqual(paths.map((path) => path.split('/').at(-1)), ['pause', 'resume', 'abandon'])
  } finally { globalThis.fetch = originalFetch }
})

test('audio source keeps bearer credentials in headers and never in the URL', () => {
  const audio = buildAuthenticatedAudioSource('/api/entertainment/guess-song/sessions/s/audio?ticket=short', 'memory-only-token', 'https://ecfc.example')
  assert.equal(audio.uri, 'https://ecfc.example/api/entertainment/guess-song/sessions/s/audio?ticket=short')
  assert.equal(audio.headers?.Authorization, 'Bearer memory-only-token')
  assert.doesNotMatch(audio.uri, /memory-only-token/)
})

test('audio source guard replaces only valid sources and preserves bearer headers', () => {
  const replaced: { uri: string; headers?: Record<string, string> }[] = []
  const player = { replace: (source: { uri: string; headers?: Record<string, string> }) => replaced.push(source) }
  const first = { uri: 'https://ecfc.example/audio-1', headers: { Authorization: 'Bearer memory-only-token' } }
  const next = { uri: 'https://ecfc.example/audio-2', headers: { Authorization: 'Bearer memory-only-token' } }

  assert.equal(replaceAudioSource(player, first), true)
  assert.equal(replaceAudioSource(player, next), true)
  assert.equal(replaced.length, 2)
  assert.equal(replaced[0]?.uri, first.uri)
  assert.equal(replaced[1]?.uri, next.uri)
  assert.equal(replaced[1]?.headers?.Authorization, next.headers.Authorization)
  assert.equal(replaceAudioSource(player, null), false)
  assert.equal(replaceAudioSource(player, undefined), false)
  assert.equal(replaceAudioSource(player, { uri: '' }), false)
  assert.equal(replaced.length, 2)
})

test('audio cleanup pauses without passing a null source to the native player', () => {
  let pauses = 0
  pauseAudio({ pause: () => { pauses += 1 } })
  assert.equal(pauses, 1)

  const play = source('app/entertainment/listen/play.tsx')
  assert.doesNotMatch(play, /player\.replace\(null\)/)
})

test('listen back cleanup leaves release ownership to expo audio and invalidates async work', () => {
  const playScreen = source('app/entertainment/listen/play.tsx')
  const entertainmentLayout = source('app/entertainment/_layout.tsx')

  assert.match(playScreen, /useFocusEffect/)
  assert.match(playScreen, /mountedRef/)
  assert.match(playScreen, /focusedRef/)
  assert.match(playScreen, /playRequestSerial/)
  assert.match(playScreen, /isCurrentPlayRequest/)
  assert.doesNotMatch(playScreen, /return stopAudio/)
  assert.match(playScreen, /router\.replace\('\/entertainment\/listen'\)/)
  assert.match(entertainmentLayout, /name="listen\/play"[\s\S]*gestureEnabled: false/)
})

test('audio player guards native calls that race with release', () => {
  const releasedPlayer = {
    pause: () => { throw new Error('released shared object') },
    replace: () => { throw new Error('released shared object') },
  }

  assert.equal(pauseAudio(releasedPlayer), false)
  assert.equal(replaceAudioSource(releasedPlayer, { uri: 'https://example.com/audio.mp3' }), false)
})

test('mistakes, rankings and expert search use only stable Phase 1 endpoints', () => {
  const api = source('src/api/entertainment.ts')
  assert.match(api, /\/api\/entertainment\/forget-lyrics/)
  assert.match(api, /\/api\/entertainment\/guess-song\/leaderboard/)
  assert.match(api, /\/api\/entertainment\/leaderboard/)
  assert.match(api, /game: 'LISTEN'/)
  assert.match(api, /\/api\/entertainment\/guess-song\/search/)
  assert.doesNotMatch(api, /want-listen|duel|undercover/i)
})

test('entertainment navigation uses normalized Expo Router index routes', () => {
  const square = source('app/(tabs)/index.tsx')
  const checkin = source('app/checkin.tsx')
  const home = source('app/entertainment/index.tsx')
  const listen = source('app/entertainment/listen/index.tsx')
  const play = source('app/entertainment/listen/play.tsx')
  assert.doesNotMatch(square, /router\.push\('\/(?:entertainment|checkin)'\)/)
  assert.ok(checkin.length > 0)
  assert.ok(home.length > 0)
  assert.match(home, /router\.push\('\/entertainment\/listen'\)/)
  assert.match(play, /router\.replace\('\/entertainment\/listen'\)/)
  assert.doesNotMatch(`${square}${home}${listen}${play}`, /\/entertainment\/index|\/entertainment\/listen\/index/)
})

test('game UI prevents duplicate answers and recovers uncertain mutations from a fresh snapshot', () => {
  const play = source('app/entertainment/listen/play.tsx')
  assert.match(play, /answerLock\.current/)
  assert.match(play, /entertainmentApi\.session\(session\.id\)/)
  assert.match(play, /answerText: answerText\.trim\(\)/)
  assert.match(play, /replaceAudioSource\(player, audioSource\)/)
  assert.match(play, /if \(!playback\.audioUrl\)/)
  assert.match(play, /AppState\.addEventListener/)
})

test('daily game completion remains server-controlled and no client reward logic exists', () => {
  const implementation = source('src/api/entertainment.ts') + source('app/entertainment/listen/play.tsx')
  assert.doesNotMatch(implementation, /DAILY_GAME|recordEntertainmentGameCompletion|reward|\+7|Prisma|DATABASE_URL|SecretId|SecretKey|AsyncStorage/)
})
