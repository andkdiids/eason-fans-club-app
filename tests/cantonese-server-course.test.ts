import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseCantoneseCourseResponse, resolveCantoneseLessonAccess, isPlayableServerAudio, getQuestionOptions } from '../src/features/cantonese/server-course'

const response = (overrides: Record<string, unknown> = {}) => ({
  courses: [
    { lessonId: 'lesson-01', lessonNumber: 1, title: '九聲六調入門', subtitle: null, description: null, sortOrder: 1, prerequisiteLessonId: null },
    { lessonId: 'lesson-02', lessonNumber: 2, title: '六調辨音', subtitle: null, description: null, sortOrder: 2, prerequisiteLessonId: 'lesson-01' },
    { lessonId: 'lesson-05', lessonNumber: 5, title: '打招呼與基本交流', subtitle: null, description: null, sortOrder: 5, prerequisiteLessonId: 'lesson-04' },
  ],
  courseReadiness: [
    { lessonId: 'lesson-01', status: 'READY' },
    { lessonId: 'lesson-02', status: 'READY' },
    { lessonId: 'lesson-05', status: 'CONTENT_NOT_READY' },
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

test('access state uses readiness and server prerequisite/progress, not array order', () => {
  const lessons = parseCantoneseCourseResponse(response()).lessons
  assert.deepEqual(resolveCantoneseLessonAccess(lessons, null), {
    'lesson-01': 'AVAILABLE',
    'lesson-02': 'LOCKED',
    'lesson-05': 'NOT_RELEASED',
  })
  assert.deepEqual(resolveCantoneseLessonAccess(lessons, { completedLessonIds: ['lesson-01', 'lesson-04'] }), {
    'lesson-01': 'COMPLETED',
    'lesson-02': 'AVAILABLE',
    'lesson-05': 'NOT_RELEASED',
  })
  const completed = resolveCantoneseLessonAccess(lessons, { completedLessonIds: ['lesson-01', 'lesson-02'] })
  assert.equal(completed['lesson-02'], 'COMPLETED')
})

test('lesson with no prerequisite is not hardcoded by lesson number', () => {
  const parsed = parseCantoneseCourseResponse(response({ courses: [
    { lessonId: 'lesson-05', lessonNumber: 5, title: '可独立开始', sortOrder: 5, prerequisiteLessonId: null },
  ], courseReadiness: [{ lessonId: 'lesson-05', status: 'READY' }], lessonContents: [], questions: [], audioAssets: [] }))
  assert.equal(resolveCantoneseLessonAccess(parsed.lessons, null)['lesson-05'], 'AVAILABLE')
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
  assert.ok(provider.indexOf('if (approvedReadyServerAsset) return resolveServer()') < provider.indexOf('const local = resolveLocalCourseAudio(audioId)'))
  assert.match(provider, /authenticated:\s*true/)
  assert.match(provider, /audioUrl\.startsWith\('https:\/\/'\)/)
})

test('question option parser is defensive and never stringifies arbitrary objects', () => {
  assert.deepEqual(getQuestionOptions([{ key: 'a', label: '早晨' }, { id: 'b', text: '拜拜' }, { unexpected: true }]), [
    { id: 'a', label: '早晨' }, { id: 'b', label: '拜拜' },
  ])
  assert.deepEqual(getQuestionOptions({ choices: ['a', 'b'] }), [{ id: '0', label: 'a' }, { id: '1', label: 'b' }])
})

test('formal course routes use authenticated server data and refresh without local fallback', () => {
  const screen = readFileSync(join(process.cwd(), 'app', 'cantonese', 'index.tsx'), 'utf8')
  const api = readFileSync(join(process.cwd(), 'src', 'features', 'cantonese', 'api', 'course.ts'), 'utf8')
  assert.match(screen, /getCantoneseCourse/)
  assert.match(screen, /useFocusEffect/)
  assert.match(screen, /RefreshControl/)
  assert.match(screen, /!next\.approvedOnly/)
  assert.doesNotMatch(screen, /CANTONESE_BEGINNER_COURSE|CANTONESE_V2|v2-candidate-bank/)
  assert.match(api, /\/api\/learning\/cantonese\/course/)
  assert.match(api, /authenticated:\s*true/)
  assert.match(api, /lessonId=/)
  assert.match(api, /SERVER_ROUTE_UNAVAILABLE/)
})

test('all legacy local course screens are gated to explicit development fixtures', () => {
  const legacyRoutes = [
    'foundation.tsx', 'course/[courseId].tsx', 'lesson/[lessonId].tsx', 'result.tsx',
    'review.tsx', 'mistakes.tsx', 'saved.tsx', 'debug.tsx', 'gallery.tsx',
  ]
  for (const route of legacyRoutes) {
    const source = readFileSync(join(process.cwd(), 'app', 'cantonese', route), 'utf8')
    assert.match(source, /isLocalCantoneseFixtureEnabled/, route)
  }
})

test('local speaking stores only a document recording reference and has no upload or scoring path', () => {
  const source = readFileSync(join(process.cwd(), 'src', 'features', 'cantonese', 'components', 'LocalSpeakingPractice.tsx'), 'utf8')
  assert.match(source, /directory:\s*'document'/)
  assert.match(source, /requestRecordingPermissionsAsync/)
  assert.match(source, /SecureStore\.setItemAsync/)
  assert.doesNotMatch(source, /apiClient|fetch\s*\(|\.upload\s*\(|speech\/assess|Accuracy|Fluency|Tone Score|Pronunciation Score/i)
})
