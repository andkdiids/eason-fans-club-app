import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { dirname, resolve } from 'node:path'
import { LOCAL_CANTONESE_V2_COURSE, LOCAL_CANTONESE_V2_FOUNDATION, LOCAL_CANTONESE_V2_ANSWER_KEY } from '../src/features/cantonese/local-v2-content'
import { createEmptyLocalV2Progress, createLocalCantoneseV2Repository } from '../src/features/cantonese/local-v2-progress-core'
import { canUseLocalCantoneseV2Fallback } from '../src/features/cantonese/local-v2-fallback'
import { getQuestionOptions } from '../src/features/cantonese/server-course'

const manifestPath = resolve(process.cwd(), 'src/features/cantonese/audio/local-v2-manifest.ts')
const manifestSource = readFileSync(manifestPath, 'utf8')
const audioEntries = [...manifestSource.matchAll(/"([^"]+)":\s*\{\s*asset:\s*require\("([^"]+\.mp3)"\)\s+as number,\s*fileSize:\s*(\d+),\s*sha256:\s*"([a-f0-9]{64})"/g)]

function makeMemoryDriver() {
  const values = new Map<string, string>()
  return {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value) },
    deleteItem: async (key: string) => { values.delete(key) },
  }
}

test('bundled V2 course exposes Foundation and all seven frozen lessons', () => {
  assert.equal(LOCAL_CANTONESE_V2_COURSE.source, 'LOCAL_BUNDLED_V2')
  assert.equal(LOCAL_CANTONESE_V2_COURSE.approvedOnly, false)
  assert.equal(LOCAL_CANTONESE_V2_FOUNDATION.tones.length, 9)
  assert.equal(LOCAL_CANTONESE_V2_FOUNDATION.questions.length, 3)
  assert.deepEqual(LOCAL_CANTONESE_V2_COURSE.lessons.map((lesson) => lesson.id), [
    'lesson-01', 'lesson-02', 'lesson-03', 'lesson-04', 'lesson-05', 'lesson-06', 'lesson-07',
  ])
  assert.equal(LOCAL_CANTONESE_V2_COURSE.lessons.reduce((count, lesson) => count + lesson.content.length, 0), 122)
  assert.equal(LOCAL_CANTONESE_V2_COURSE.lessons.reduce((count, lesson) => count + lesson.questions.length, 0), 79)
  assert.equal(Object.keys(LOCAL_CANTONESE_V2_ANSWER_KEY).length, 73)
  assert.ok(LOCAL_CANTONESE_V2_COURSE.lessons.every((lesson) => lesson.content.length > 0 && lesson.questions.length > 0))
})

test('all 126 audio IDs statically resolve to non-empty matching bundled MP3 files', () => {
  const ids = audioEntries.map((entry) => entry[1])
  const paths = audioEntries.map((entry) => entry[2])
  assert.equal(audioEntries.length, 126)
  assert.equal(new Set(ids).size, 126)
  assert.equal(new Set(paths).size, 126)
  for (const entry of audioEntries) {
    const [, , relativePath, declaredSize, declaredHash] = entry
    const filePath = resolve(dirname(manifestPath), relativePath.replace(/\\/g, '/'))
    assert.equal(existsSync(filePath), true, `missing ${relativePath}`)
    const bytes = readFileSync(filePath)
    assert.ok(bytes.length > 0, `empty ${relativePath}`)
    assert.equal(bytes.length, Number(declaredSize), `size mismatch ${relativePath}`)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), declaredHash, `hash mismatch ${relativePath}`)
    assert.ok(bytes.subarray(0, 3).equals(Buffer.from('ID3')) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0), `invalid MP3 header ${relativePath}`)
  }
})

test('every frozen course and Foundation audio reference resolves locally', () => {
  const ids = new Set(audioEntries.map((entry) => entry[1]))
  const references: string[] = [
    LOCAL_CANTONESE_V2_FOUNDATION.phrase.audioId,
    ...LOCAL_CANTONESE_V2_FOUNDATION.tones.map((tone) => tone.audioId),
    ...LOCAL_CANTONESE_V2_FOUNDATION.questions.flatMap((question) => question.audioId ? [question.audioId] : []),
    ...LOCAL_CANTONESE_V2_COURSE.lessons.flatMap((lesson) => [
      ...lesson.content.flatMap((content) => content.audioId ? [content.audioId] : []),
      ...lesson.questions.flatMap((question) => question.audioId ? [question.audioId] : []),
    ]),
  ]
  assert.ok(references.length > 0)
  for (const id of references) assert.ok(ids.has(id), `unresolved bundled audio ID: ${id}`)
  assert.match(manifestSource, /audioApproved:\s*false/)
  assert.match(manifestSource, /PENDING_HUMAN_AUDIO_QA/)
  assert.match(manifestSource, /"少".*"腩".*"面"/)
})

test('local V2 progress is user-isolated, unlocks sequentially, and provides real wrong-answer review', async () => {
  const driver = makeMemoryDriver()
  const learnerA = createLocalCantoneseV2Repository('learner-a', driver)
  const learnerB = createLocalCantoneseV2Repository('learner-b', driver)
  const firstLesson = LOCAL_CANTONESE_V2_COURSE.lessons[0]
  const gradeable = firstLesson.questions.filter((question) => Object.hasOwn(LOCAL_CANTONESE_V2_ANSWER_KEY, question.id))
  await learnerA.updateLesson(firstLesson.id, 'START', '2026-10-24T00:00:00.000Z')
  await learnerA.updateLesson(firstLesson.id, 'TEACHING_COMPLETE', '2026-10-24T00:01:00.000Z')

  const firstQuestion = gradeable[0]
  const options = getQuestionOptions(firstQuestion.options)
  const answer = LOCAL_CANTONESE_V2_ANSWER_KEY[firstQuestion.id]
  const wrong = options.find((option) => !answer.includes(option.id))
  assert.ok(wrong)
  const wrongResult = await learnerA.submitAnswer(firstQuestion.id, [wrong.id], '2026-10-24T00:02:00.000Z')
  assert.equal(wrongResult.correct, false)
  assert.equal(wrongResult.progress.source, 'LOCAL_ONLY')

  for (const question of gradeable) {
    await learnerA.submitAnswer(question.id, [...LOCAL_CANTONESE_V2_ANSWER_KEY[question.id]], '2026-10-24T00:03:00.000Z')
  }
  await learnerA.updateLesson(firstLesson.id, 'QUESTIONS_COMPLETE', '2026-10-24T00:04:00.000Z')
  const completed = await learnerA.updateLesson(firstLesson.id, 'COMPLETE', '2026-10-24T00:05:00.000Z')
  assert.equal(completed.lessons.find((lesson) => lesson.lessonId === 'lesson-02')?.state, 'AVAILABLE')

  const review = await learnerA.getReviewQueue('DUE', 8)
  assert.ok(review.some((item) => item.questionId === firstQuestion.id && item.wrongCount === 1))
  assert.equal(review.find((item) => item.questionId === firstQuestion.id)?.correctAnswer.length, answer.length)
  assert.equal((await learnerB.getProgress()).lessons.find((lesson) => lesson.lessonId === 'lesson-01')?.startedAt, null)
  assert.deepEqual(createEmptyLocalV2Progress().lessons['lesson-01'].answeredQuestionIds, [])
})

test('Beta falls back only for unavailable Server responses; auth and rate limits remain Server-owned', () => {
  for (const status of [0, 404, 405, 500, 502, 503]) assert.equal(canUseLocalCantoneseV2Fallback(status), true)
  for (const status of [400, 401, 403, 409, 429]) assert.equal(canUseLocalCantoneseV2Fallback(status), false)
  const api = readFileSync(resolve(process.cwd(), 'src/features/cantonese/api/course.ts'), 'utf8')
  const home = readFileSync(resolve(process.cwd(), 'app/cantonese/index.tsx'), 'utf8')
  const lesson = readFileSync(resolve(process.cwd(), 'app/cantonese/server-lesson/[lessonId].tsx'), 'utf8')
  assert.match(api, /if \(!shouldUseLocalFallback\(error\)\) throw error/)
  assert.match(api, /source: 'LOCAL_ONLY'/)
  assert.match(home, /本地课程 · LOCAL_ONLY/)
  assert.match(lesson, /本机保存的学习进度 · LOCAL_ONLY/)
  assert.match(lesson, /isLocalCourseAudioAvailable/)
})
