import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  FOUNDATION_MNEMONIC, FOUNDATION_QUIZ_START, FOUNDATION_STEP_COUNT, FOUNDATION_TONES,
  emptyFoundationProgress, foundationLessonResult, nextFoundationProgress, parseFoundationProgress,
} from '../src/features/cantonese/foundation'
import { createFoundationRepository } from '../src/features/cantonese/foundation-repository-core'
import { createLearningProgressRepository, type LearningKeyValueDriver } from '../src/features/cantonese/repository-core'

function driver(): LearningKeyValueDriver {
  const values = new Map<string, string>()
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value) },
    deleteItem: async (key) => { values.delete(key) },
  }
}

test('foundation starts with teaching and quiz opens only after teaching stages', () => {
  let progress = emptyFoundationProgress()
  assert.equal(progress.step, 0)
  assert.equal(progress.completedAt, null)
  for (let index = 0; index < FOUNDATION_QUIZ_START; index += 1) progress = nextFoundationProgress(progress)
  assert.equal(progress.step, FOUNDATION_QUIZ_START)
  assert.deepEqual(nextFoundationProgress(progress), progress)
  progress = nextFoundationProgress(progress, true)
  progress = nextFoundationProgress(progress, false)
  progress = nextFoundationProgress(progress, true)
  assert.equal(progress.step, FOUNDATION_STEP_COUNT)
  assert.deepEqual(progress.answers, [true, false, true])
  assert.ok(progress.completedAt)
  assert.deepEqual(nextFoundationProgress(progress), progress)
})

test('nine supplied readings are explicit and have server audio IDs', () => {
  assert.equal(FOUNDATION_MNEMONIC, '番茄牛腩面不吃辣')
  assert.deepEqual(FOUNDATION_TONES.map(({ character, jyutping }) => [character, jyutping]), [
    ['番', 'faan1'], ['茄', 'ke2'], ['酱', 'zoeng3'], ['牛', 'ngau4'], ['腩', 'naam5'],
    ['面', 'min6'], ['不', 'bat1'], ['吃', 'hek3'], ['辣', 'laat6'],
  ])
  assert.equal(new Set(FOUNDATION_TONES.map((item) => item.audioId)).size, 9)
  assert.ok(FOUNDATION_TONES.every((item) => item.audioId.startsWith('foundation.tone.')))
})

test('progress parser handles missing and corrupt local data safely', () => {
  assert.deepEqual(parseFoundationProgress(null), emptyFoundationProgress())
  assert.deepEqual(parseFoundationProgress({ step: -10, answers: ['bad'], completedAt: 55 }), emptyFoundationProgress())
  assert.equal(parseFoundationProgress({ step: 999, answers: [true, false, true], completedAt: 'ok' }).step, FOUNDATION_STEP_COUNT - 1)
  assert.equal(parseFoundationProgress({ step: 999, answers: [true, false, true], completedAt: new Date().toISOString() }).step, FOUNDATION_STEP_COUNT)
  assert.equal(parseFoundationProgress({ step: 16, answers: [], completedAt: 'bad' }).step, FOUNDATION_QUIZ_START)
})

test('foundation progress persists per user and resumes after reopening', async () => {
  const storage = driver()
  const userA = createFoundationRepository('user/A', storage)
  const userB = createFoundationRepository('user/B', storage)
  const next = nextFoundationProgress(emptyFoundationProgress())
  await userA.save(next)
  assert.equal((await createFoundationRepository('user/A', storage).get()).step, 1)
  assert.deepEqual(await userB.get(), emptyFoundationProgress())
  await userA.reset()
  assert.deepEqual(await userA.get(), emptyFoundationProgress())
})

test('completed foundation review starts at step zero, survives restart, and never erases first completion', async () => {
  const storage = driver()
  const foundationRepo = createFoundationRepository('learner', storage)
  const learningRepo = createLearningProgressRepository('learner', storage)
  let first = emptyFoundationProgress()
  for (let index = 0; index < FOUNDATION_QUIZ_START; index += 1) first = nextFoundationProgress(first)
  first = nextFoundationProgress(first, true)
  first = nextFoundationProgress(first, true)
  first = nextFoundationProgress(first, false)
  await foundationRepo.save(first)
  const firstResult = foundationLessonResult(first, 'beginner')
  assert.ok(firstResult)
  await learningRepo.completeLesson(firstResult.lessonId, firstResult)
  let review = emptyFoundationProgress()
  await foundationRepo.saveReviewSession(review)
  assert.equal((await foundationRepo.get()).completedAt, first.completedAt)
  assert.equal((await createFoundationRepository('learner', storage).getReviewSession())?.step, 0)
  review = nextFoundationProgress(review)
  await foundationRepo.saveReviewSession(review)
  assert.equal((await createFoundationRepository('learner', storage).getReviewSession())?.step, 1)
  for (let index = 1; index < FOUNDATION_QUIZ_START; index += 1) review = nextFoundationProgress(review)
  review = nextFoundationProgress(review, true)
  review = nextFoundationProgress(review, false)
  review = nextFoundationProgress(review, false)
  const reviewResult = foundationLessonResult(review, 'beginner')
  assert.ok(reviewResult)
  const progress = await learningRepo.completeLesson(reviewResult.lessonId, reviewResult)
  await foundationRepo.clearReviewSession()
  assert.equal((await foundationRepo.get()).completedAt, first.completedAt)
  assert.equal(await foundationRepo.getReviewSession(), null)
  assert.equal(progress.lessonRecords?.[firstResult.lessonId].firstCompletedAt, first.completedAt)
  assert.equal(progress.lessonRecords?.[firstResult.lessonId].bestScorePercent, 67)
  assert.equal(progress.lessonRecords?.[firstResult.lessonId].lastReviewScorePercent, 33)
  assert.equal(progress.lessonRecords?.[firstResult.lessonId].reviewCount, 1)
  assert.equal(progress.activityLessonCount, 1)
  assert.deepEqual(progress.completedLessonIds, [firstResult.lessonId])
})

test('foundation screen starts a separate review instead of advancing completed original progress', () => {
  const screen = readFileSync(join(process.cwd(), 'app/cantonese/foundation.tsx'), 'utf8')
  const home = readFileSync(join(process.cwd(), 'app/cantonese/index.tsx'), 'utf8')
  assert.match(home, /CANTONESE_FEATURE_NAME = '番茄牛腩面不吃辣'/)
  assert.doesNotMatch(home, /const COURSE_NAME = '番茄牛腩面不吃辣'/)
  assert.match(screen, /label="从教学开始重温"/)
  assert.match(screen, /saveReviewSession\(fresh\)/)
  assert.match(screen, /nextFoundationProgress\(reviewProgress, answer\)/)
  assert.match(screen, /clearReviewSession\(\)/)
  assert.match(screen, /历史最好/)
  assert.match(screen, /从教学重新开始|从头重温/)
})

test('completed foundation can count as the first lesson in the existing daily progress', async () => {
  const storage = driver()
  const repository = createLearningProgressRepository('learner', storage)
  let foundation = emptyFoundationProgress()
  for (let index = 0; index < FOUNDATION_QUIZ_START; index += 1) foundation = nextFoundationProgress(foundation)
  foundation = nextFoundationProgress(foundation, true)
  foundation = nextFoundationProgress(foundation, false)
  foundation = nextFoundationProgress(foundation, true)
  const result = foundationLessonResult(foundation, 'beginner')
  assert.ok(result)
  assert.equal(result.lessonId, 'foundation.nine-tones')
  assert.equal(result.correctCount, 2)
  assert.equal(result.wrongCount, 1)
  await repository.completeLesson(result.lessonId, result)
  const progress = await repository.getProgress()
  assert.deepEqual(progress.completedLessonIds, ['foundation.nine-tones'])
  assert.equal(progress.activityLessonCount, 1)
  assert.equal(progress.streakDays, 1)
  assert.equal(foundationLessonResult(emptyFoundationProgress(), 'beginner'), null)
})

test('Beta entry exposes the bundled foundation and restores the original local course for Release', () => {
  const home = readFileSync(join(process.cwd(), 'app/cantonese/index.tsx'), 'utf8')
  const lesson = readFileSync(join(process.cwd(), 'app/cantonese/lesson/[lessonId].tsx'), 'utf8')
  const course = readFileSync(join(process.cwd(), 'app/cantonese/course/[courseId].tsx'), 'utf8')
  assert.match(home, /getCantoneseCourse/)
  assert.match(home, /snapshot\.source === 'LOCAL_BUNDLED_V2'/)
  assert.match(home, /发音基础/)
  assert.match(home, /CANTONESE_BEGINNER_COURSE/)
  assert.match(home, /FOUNDATION_TITLE|\/cantonese\/foundation/)
  assert.doesNotMatch(lesson + course, /isLocalCantoneseFixtureEnabled|LocalFixtureUnavailable/)
  const foundationScreen = readFileSync(join(process.cwd(), 'app/cantonese/foundation.tsx'), 'utf8')
  assert.doesNotMatch(foundationScreen, /isLocalCantoneseFixtureEnabled|LocalFixtureUnavailable/)
})
