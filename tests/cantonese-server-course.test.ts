import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseCantoneseCourseResponse, parseCantoneseProgressResponse, resolveCantoneseLessonAccess, isPlayableServerAudio, getQuestionOptions } from '../src/features/cantonese/server-course'

const response = (overrides: Record<string, unknown> = {}) => ({
  courses: [
    { lessonId: 'lesson-01', lessonNumber: 1, title: '九聲六調入門', subtitle: null, description: null, sortOrder: 1, prerequisiteLessonId: null },
    { lessonId: 'lesson-02', lessonNumber: 2, title: '六調辨音', subtitle: null, description: null, sortOrder: 2, prerequisiteLessonId: 'lesson-01' },
    { lessonId: 'lesson-05', lessonNumber: 5, title: '打招呼與基本交流', subtitle: null, description: null, sortOrder: 5, prerequisiteLessonId: 'lesson-04' },
  ],
  lessons: [],
  courseReadiness: [
    { lessonId: 'lesson-01', status: 'READY', assessmentAvailability: 'READY', questionCount: 2, approvedQuestionCount: 2 },
    { lessonId: 'lesson-02', status: 'READY', assessmentAvailability: 'READY', questionCount: 2, approvedQuestionCount: 2 },
    { lessonId: 'lesson-05', status: 'CONTENT_NOT_READY', assessmentAvailability: 'REVIEW_PENDING', questionCount: 0, approvedQuestionCount: 0 },
  ],
  lessonContents: [
    { externalId: 'approved-1', lessonId: 'lesson-01', stageId: 'intro', stepId: 's1', section: null, sortOrder: 1, title: null, body: null, contentType: 'SENTENCE', displayText: '早晨', jyutping: null, translation: null, explanation: null, usageNote: null, audioId: null, requiresAudio: true, requiresSpeaking: false },
  ],
  questions: [
    { externalId: 'q1', lessonId: 'lesson-01', stageId: 'quiz', questionType: 'SPEAKING', prompt: '讀一次', options: null, explanation: null, prerequisiteContentIds: ['approved-1'], audioId: null, speakingReferenceId: 'approved-1', sortOrder: 1 },
    { externalId: 'q2', lessonId: 'lesson-01', stageId: 'quiz', questionType: 'FUTURE_TYPE', prompt: '新題型', options: null, explanation: null, prerequisiteContentIds: [], audioId: null, speakingReferenceId: null, sortOrder: 2 },
  ],
  audioAssets: [],
  statusFilter: 'APPROVED_ONLY',
  code: 'OK',
  ...overrides,
})

test('parses actual approved-only course contract and tolerates nullable and unknown fields', () => {
  const parsed = parseCantoneseCourseResponse(response({ futureField: { ignored: true } }))
  assert.equal(parsed.approvedOnly, true)
  assert.equal(parsed.lessons.length, 3)
  assert.equal(parsed.lessons[0].content[0].displayText, '早晨')
  assert.equal(parsed.lessons[0].content[0].jyutping, null)
  assert.equal(parsed.lessons[0].content[0].translation, null)
  assert.equal(parsed.lessons[0].questions[0].type, 'SPEAKING')
  assert.equal(parsed.lessons[0].questions[1].type, 'UNKNOWN')
  assert.equal(parsed.lessons[0].questions[0].speakingReferenceId, 'approved-1')
})

test('fails closed when statusFilter is missing and never promotes a local candidate', () => {
  const parsed = parseCantoneseCourseResponse(response({ statusFilter: undefined }))
  assert.equal(parsed.approvedOnly, false)
  assert.equal(parseCantoneseCourseResponse(null).lessons.length, 0)
  const empty = parseCantoneseCourseResponse({ statusFilter: 'APPROVED_ONLY', code: 'EMPTY_CONTENT', courses: [], courseReadiness: [], lessonContents: [], questions: [], audioAssets: [] })
  assert.deepEqual(empty.lessons, [])
})

test('malformed HTTP 200 course contracts are not accepted as a legitimate empty catalogue', () => {
  const validEmpty = parseCantoneseCourseResponse({
    statusFilter: 'APPROVED_ONLY', code: 'EMPTY_CONTENT', lessons: [], courses: [], courseReadiness: [],
    lessonContents: [], questions: [], audioAssets: [],
  })
  assert.equal(validEmpty.approvedOnly, true)
  assert.deepEqual(validEmpty.lessons, [])

  for (const malformed of [
    response({ courses: undefined }),
    response({ questions: undefined }),
    response({ audioAssets: undefined }),
    response({ code: 'OK', courses: [{ lessonId: 'lesson-01' }] }),
    response({ code: 'UNKNOWN' }),
  ]) {
    assert.equal(parseCantoneseCourseResponse(malformed).approvedOnly, false)
  }
})

test('access state uses readiness and server prerequisite/progress, not array order', () => {
  const lessons = parseCantoneseCourseResponse(response()).lessons
  const firstState = parseCantoneseProgressResponse({ code: 'OK', lessons: [
    { lessonId: 'lesson-01', lessonNumber: 1, prerequisiteLessonId: null, state: 'AVAILABLE' },
    { lessonId: 'lesson-02', lessonNumber: 2, prerequisiteLessonId: 'lesson-01', state: 'LOCKED' },
    { lessonId: 'lesson-05', lessonNumber: 5, prerequisiteLessonId: 'lesson-04', state: 'NOT_RELEASED' },
  ] })
  assert.deepEqual(resolveCantoneseLessonAccess(lessons, firstState), {
    'lesson-01': 'AVAILABLE',
    'lesson-02': 'LOCKED',
    'lesson-05': 'NOT_RELEASED',
  })
  const updated = parseCantoneseProgressResponse({ code: 'OK', lessons: [
    { lessonId: 'lesson-01', lessonNumber: 1, prerequisiteLessonId: null, state: 'COMPLETED' },
    { lessonId: 'lesson-02', lessonNumber: 2, prerequisiteLessonId: 'lesson-01', state: 'AVAILABLE' },
    { lessonId: 'lesson-05', lessonNumber: 5, prerequisiteLessonId: 'lesson-04', state: 'LOCKED' },
  ] })
  assert.deepEqual(resolveCantoneseLessonAccess(lessons, updated), {
    'lesson-01': 'COMPLETED',
    'lesson-02': 'AVAILABLE',
    'lesson-05': 'LOCKED',
  })
  const invalid = parseCantoneseProgressResponse({ code: 'ERROR', lessons: [] })
  assert.deepEqual(resolveCantoneseLessonAccess(lessons, invalid), {
    'lesson-01': 'NOT_RELEASED',
    'lesson-02': 'NOT_RELEASED',
    'lesson-05': 'NOT_RELEASED',
  })
})

test('lesson with no prerequisite is not hardcoded by lesson number', () => {
  const parsed = parseCantoneseCourseResponse(response({ courses: [
    { lessonId: 'lesson-05', lessonNumber: 5, title: '可独立开始', sortOrder: 5, prerequisiteLessonId: null },
  ], courseReadiness: [{ lessonId: 'lesson-05', status: 'READY', assessmentAvailability: 'REVIEW_PENDING', questionCount: 0, approvedQuestionCount: 0 }], lessonContents: [], questions: [], audioAssets: [] }))
  const progress = parseCantoneseProgressResponse({ code: 'OK', lessons: [
    { lessonId: 'lesson-05', lessonNumber: 5, prerequisiteLessonId: null, state: 'AVAILABLE' },
  ] })
  assert.equal(resolveCantoneseLessonAccess(parsed.lessons, progress)['lesson-05'], 'AVAILABLE')
})

test('progress parser uses authoritative Server states and fails closed for missing or unknown states', () => {
  const parsed = parseCantoneseProgressResponse({ code: 'OK', futureField: true, lessons: [
    { lessonId: 'lesson-01', lessonNumber: 1, prerequisiteLessonId: null, state: 'COMPLETED', completedAt: '2026-10-01T00:00:00.000Z' },
    { lessonId: 'lesson-02', lessonNumber: 2, prerequisiteLessonId: 'lesson-01', state: 'FUTURE_STATE' },
    { lessonId: 'lesson-03', lessonNumber: 3, prerequisiteLessonId: 'lesson-02' },
  ] })
  assert.equal(parsed.contractValid, true)
  assert.equal(parsed.lessons[0].state, 'COMPLETED')
  assert.equal(parsed.lessons[0].completedAt, '2026-10-01T00:00:00.000Z')
  assert.equal(parsed.lessons[1].state, 'NOT_RELEASED')
  assert.equal(parsed.lessons[2].state, 'NOT_RELEASED')
  assert.equal(parsed.lessons[2].prerequisiteLessonId, 'lesson-02')
})

test('progress parser preserves Server answer receipts and current per-question correctness', () => {
  const parsed = parseCantoneseProgressResponse({ code: 'OK', lessons: [
    { lessonId: 'lesson-01', lessonNumber: 1, state: 'AVAILABLE', answeredQuestionIds: ['q1', 'q2'], answeredQuestionCount: 2, correctAttemptCount: 3, correctQuestionCount: 1, wrongQuestionCount: 2 },
  ] })
  assert.deepEqual(parsed.lessons[0].answeredQuestionIds, ['q1', 'q2'])
  assert.equal(parsed.lessons[0].answeredQuestionCount, 2)
  assert.equal(parsed.lessons[0].correctAttemptCount, 3)
  assert.equal(parsed.lessons[0].correctQuestionCount, 1)
  assert.equal(parsed.lessons[0].wrongQuestionCount, 2)
})

test('offline progress cache cannot unlock a lesson that the last Server snapshot kept locked', () => {
  const lessons = parseCantoneseCourseResponse(response()).lessons
  const cached = parseCantoneseProgressResponse({ code: 'OK', lessons: [
    { lessonId: 'lesson-01', lessonNumber: 1, prerequisiteLessonId: null, state: 'COMPLETED' },
    { lessonId: 'lesson-02', lessonNumber: 2, prerequisiteLessonId: 'lesson-01', state: 'LOCKED' },
    { lessonId: 'lesson-05', lessonNumber: 5, prerequisiteLessonId: 'lesson-04', state: 'NOT_RELEASED' },
  ] }, 'CACHE')
  assert.equal(cached.source, 'CACHE')
  assert.deepEqual(resolveCantoneseLessonAccess(lessons, cached), {
    'lesson-01': 'COMPLETED',
    'lesson-02': 'LOCKED',
    'lesson-05': 'NOT_RELEASED',
  })
})

test('lesson assessment readiness is consumed from the Server definition, not inferred from local question arrays', () => {
  const parsed = parseCantoneseCourseResponse(response())
  assert.equal(parsed.lessons[0].assessmentAvailability, 'READY')
  assert.equal(parsed.lessons[0].questionCount, 2)
  assert.equal(parsed.lessons[0].approvedQuestionCount, 2)
  assert.equal(parsed.lessons.find((lesson) => lesson.id === 'lesson-05')?.assessmentAvailability, 'REVIEW_PENDING')
})

test('dynamic server audio is permitted only when it is in approved READY metadata', () => {
  const parsed = parseCantoneseCourseResponse(response({
    audioAssets: [{ externalId: 'lesson05.speaking.0001', audioKey: 'hash', audioVersion: 2, checksum: 'abc', fileSize: 2048 }],
    lessonContents: [{ externalId: 'approved-1', lessonId: 'lesson-01', stageId: 's', stepId: '1', sortOrder: 1, displayText: '你好', audioId: 'lesson05.speaking.0001', requiresAudio: true, requiresSpeaking: true }],
  }))
  const lesson = parsed.lessons[0]
  assert.equal(isPlayableServerAudio('lesson05.speaking.0001', lesson.audio), true)
  assert.equal(isPlayableServerAudio('foundation.unlisted', lesson.audio), false)
  assert.equal(isPlayableServerAudio(null, lesson.audio), false)
  assert.equal(lesson.audio[0].status, 'READY')
  const provider = readFileSync(join(process.cwd(), 'src', 'features', 'cantonese', 'audio', 'provider.ts'), 'utf8')
  assert.ok(provider.indexOf('const local = resolveLocalCourseAudio(audioId)') < provider.indexOf('if (approvedReadyServerAsset) return resolveServer()'))
  assert.match(provider, /authenticated:\s*true/)
  assert.match(provider, /audioUrl\.startsWith\('https:\/\/'\)/)
})

test('question option parser is defensive and never stringifies arbitrary objects', () => {
  assert.deepEqual(getQuestionOptions([{ key: 'a', label: '早晨' }, { id: 'b', text: '拜拜' }, { unexpected: true }]), [
    { id: 'a', label: '早晨' }, { id: 'b', label: '拜拜' },
  ])
  assert.deepEqual(getQuestionOptions({ choices: ['a', 'b'] }), [{ id: '0', label: 'a' }, { id: '1', label: 'b' }])
})

test('course routes use an approved V2 Server response or the bundled local fallback', () => {
  const screen = readFileSync(join(process.cwd(), 'app', 'cantonese', 'index.tsx'), 'utf8')
  const api = readFileSync(join(process.cwd(), 'src', 'features', 'cantonese', 'api', 'course.ts'), 'utf8')
  assert.match(screen, /getCantoneseCourse/)
  assert.match(screen, /useFocusEffect/)
  assert.match(screen, /RefreshControl/)
  assert.match(screen, /!next\.approvedOnly/)
  assert.match(screen, /CANTONESE_BEGINNER_COURSE/)
  assert.match(screen, /groupCantoneseLessonsByUnit/)
  assert.doesNotMatch(screen, /CANTONESE_V2|v2-candidate-bank/)
  assert.match(api, /\/api\/learning\/cantonese\/course/)
  assert.match(api, /authenticated:\s*true/)
  assert.match(api, /LOCAL_BUNDLED_V2/)
  assert.match(api, /\/api\/learning\/cantonese\/progress/)
  assert.match(api, /updateCantoneseLessonProgress/)
  assert.match(api, /SecureStore\.setItemAsync/)
  assert.match(api, /SecureStore\.getItemAsync/)
  assert.match(api, /authenticated:\s*true/)
  assert.ok(api.indexOf('apiClient.get<unknown>(PROGRESS_ENDPOINT') < api.lastIndexOf('readCachedProgress(userId)'))
  assert.match(api, /canUseLocalCantoneseV2Fallback\(error\.status\)/)
  assert.match(api, /cantonese-progress-v1-/)
  assert.match(screen, /getCantoneseProgress/)
  assert.match(screen, /resolveCantoneseLessonAccess/)
  assert.match(screen, /getCantoneseProgress\(user\.id, next\.source\)/)
  assert.match(screen, /!loading && error/)
  assert.match(screen, /next\.source !== 'LOCAL_BUNDLED_V2' && !next\.approvedOnly/)
  assert.match(screen, /error\.status === 404/)
  assert.match(screen, /error\.status >= 500/)
  assert.match(screen, /error\.status === 0/)
  assert.match(screen, /onPress=\{\(\) => void load\(\)\}/)
  assert.match(screen, /重试/)
  assert.match(screen, /离线时暂不能开启新课程/)
})

test('lesson runner grades against the Server or local V2 repository and restores progress', () => {
  const screen = readFileSync(join(process.cwd(), 'app', 'cantonese', 'server-lesson', '[lessonId].tsx'), 'utf8')
  assert.match(screen, /getCantoneseProgress/)
  assert.match(screen, /updateCantoneseLessonProgress\(user\.id, lessonId, 'START', next\.source\)/)
  assert.match(screen, /markTeachingComplete/)
  assert.match(screen, /'QUESTIONS_COMPLETE'/)
  assert.match(screen, /'COMPLETE'/)
  assert.match(screen, /assessmentAvailability === 'READY'/)
  assert.match(screen, /question\.type !== 'SPEAKING'/)
  assert.match(screen, /不需要評分/)
  assert.match(screen, /progress\?\.source === 'CACHE'/)
  assert.match(screen, /getCantoneseProgress\(user\.id, next\.source\)/)
  assert.match(screen, /submitCantoneseAnswer\(current\.question\.id, selectedIds, 'LESSON'/)
  assert.match(screen, /progress\?\.source === 'LOCAL_ONLY'/)
  assert.match(screen, /FeedbackSheet/)
  assert.match(screen, /currentSequenceIndex/)
  assert.match(screen, /submittedQuestionIds/)
  assert.doesNotMatch(screen, /question\.explanation \? <Text/)
  assert.doesNotMatch(screen, /completedLessonIds|lessonNumber\s*-\s*1|lessonIndex\s*-\s*1/)
  const resolver = readFileSync(join(process.cwd(), 'src', 'features', 'cantonese', 'server-course.ts'), 'utf8').split('export function resolveCantoneseLessonAccess')[1]
  assert.doesNotMatch(resolver, /lessonNumber|sortOrder|index\s*-\s*1/)
  assert.doesNotMatch(screen, /speech\/assess|uploadRecording|accuracyScore|pronunciationScore/i)
})

test('learning answer and review APIs use the shared authenticated ApiClient and no local answer key', () => {
  const api = readFileSync(join(process.cwd(), 'src', 'features', 'cantonese', 'api', 'course.ts'), 'utf8')
  const review = readFileSync(join(process.cwd(), 'app', 'cantonese', 'review.tsx'), 'utf8')
  const mistakes = readFileSync(join(process.cwd(), 'app', 'cantonese', 'mistakes.tsx'), 'utf8')
  assert.match(api, /apiClient\.post<unknown>\(.*authenticated:\s*true/s)
  assert.match(api, /const ANSWER_ENDPOINT = '\/api\/learning\/cantonese\/questions'/)
  assert.match(api, /encodeURIComponent\(questionId\)/)
  assert.match(api, /\/answer/)
  assert.match(api, /api\/learning\/cantonese\/review/)
  assert.match(review, /submitCantoneseAnswer\(current\.questionId, selectedIds, 'REVIEW', \{ userId: user\?\.id, source: progressSource/)
  assert.match(review, /FeedbackSheet/)
  assert.match(mistakes, /getCantoneseReviewQueue/)
  assert.match(mistakes, /正确答案：\{item\.correctAnswer\.join/)
})

test('legacy previews stay development-only while the original course and V2 foundation are Beta routes', () => {
  const legacyPreviewRoutes = [
    'result.tsx',
    'review.tsx', 'mistakes.tsx', 'debug.tsx', 'gallery.tsx',
  ]
  for (const route of legacyPreviewRoutes) {
    const source = readFileSync(join(process.cwd(), 'app', 'cantonese', route), 'utf8')
    assert.match(source, /isLocalCantoneseFixtureEnabled/, route)
  }
  for (const route of ['course/[courseId].tsx', 'lesson/[lessonId].tsx']) {
    const source = readFileSync(join(process.cwd(), 'app', 'cantonese', route), 'utf8')
    assert.doesNotMatch(source, /isLocalCantoneseFixtureEnabled|LocalFixtureUnavailable/, route)
  }
})

test('local speaking stores only a document recording reference and has no upload or scoring path', () => {
  const source = readFileSync(join(process.cwd(), 'src', 'features', 'cantonese', 'components', 'LocalSpeakingPractice.tsx'), 'utf8')
  assert.match(source, /directory:\s*'document'/)
  assert.match(source, /requestRecordingPermissionsAsync/)
  assert.match(source, /SecureStore\.setItemAsync/)
  assert.doesNotMatch(source, /apiClient|fetch\s*\(|\.upload\s*\(|speech\/assess|Accuracy|Fluency|Tone Score|Pronunciation Score/i)
})
