import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CANTONESE_LEGACY_LIFE_COURSE } from '../src/features/cantonese/content'
import { advanceStreak, allLessons, dateKeyForShanghai, visibleStreakDays, evaluateChoice, evaluateMatchPair, evaluateOrder, isLessonUnlocked, nextLessonInReview, nextUnlockedLesson, playableExercises, scoredExerciseCorrect, selectReviewMistakes } from '../src/features/cantonese/engine'
import type { Course, LessonResultSnapshot, LessonSessionSnapshot, MistakeRecord } from '../src/features/cantonese/domain'
import { validateCourse } from '../src/features/cantonese/schema'
import { ChunkedLearningStore, createLearningProgressRepository, type LearningKeyValueDriver } from '../src/features/cantonese/repository-core'
import { isLocalCourseAudioAvailable, resolveLocalCourseAudio } from '../src/features/cantonese/audio/catalog'

class MemoryDriver implements LearningKeyValueDriver {
  values = new Map<string, string>()
  async getItem(key: string) { return this.values.get(key) ?? null }
  async setItem(key: string, value: string) { this.values.set(key, value) }
  async deleteItem(key: string) { this.values.delete(key) }
}

test('course schema requires explicit Traditional Chinese, Jyutping, Mandarin meanings, and short lessons', () => {
  assert.deepEqual(validateCourse(CANTONESE_LEGACY_LIFE_COURSE), [])
  const lessons = allLessons(CANTONESE_LEGACY_LIFE_COURSE)
  assert.equal(lessons.length, 5)
  assert.ok(lessons.every((lesson) => lesson.exercises.length >= 6 && lesson.exercises.length <= 10))
  assert.ok(CANTONESE_LEGACY_LIFE_COURSE.knowledgeItems.every((item) => item.text.length > 0 && item.jyutping.length > 0 && item.meaning.length > 0))

  const malformed = JSON.parse(JSON.stringify(CANTONESE_LEGACY_LIFE_COURSE)) as Course
  malformed.knowledgeItems[0].jyutping = ''
  const order = malformed.units[0].lessons[0].exercises.find((exercise) => exercise.type === 'ORDER')
  if (order?.type === 'ORDER') order.answerTokenIds = [order.answerTokenIds[0], order.answerTokenIds[0]]
  const issues = validateCourse(malformed)
  assert.ok(issues.some((issue) => issue.path.includes('jyutping')))
  assert.ok(issues.some((issue) => issue.path.includes('answerTokenIds')))
})

test('course schema rejects ambiguous answers, malformed Jyutping, and unrecorded listening', () => {
  const malformed = JSON.parse(JSON.stringify(CANTONESE_LEGACY_LIFE_COURSE)) as Course
  malformed.knowledgeItems[0].jyutping = 'nei hou2'
  const choice = malformed.units[0].lessons[0].exercises.find((exercise) => exercise.type === 'CHOICE')
  if (choice?.type === 'CHOICE') choice.choices[0].text = choice.choices[1].text
  malformed.units[0].lessons[0].exercises.push({ id: 'unrecorded-listen', type: 'LISTEN_CHOICE', prompt: '听录音', knowledgeItemIds: ['greeting_morning'], audioId: 'life.greeting.morning', choices: [{ id: 'a', text: '早晨' }, { id: 'b', text: '拜拜' }], correctChoiceId: 'a' })
  const issues = validateCourse(malformed)
  assert.ok(issues.some((issue) => issue.path.includes('jyutping')))
  assert.ok(issues.some((issue) => issue.message.includes('Choice texts')))
  assert.ok(issues.some((issue) => issue.message.includes('real playable')))
})

test('all native feature routes exist and use the shared app theme', () => {
  const routes = ['index.tsx', 'course/[courseId].tsx', 'lesson/[lessonId].tsx', 'result.tsx', 'review.tsx', 'mistakes.tsx', 'saved.tsx']
  for (const route of routes) {
    const path = join(process.cwd(), 'app', 'cantonese', route)
    assert.equal(existsSync(path), true, route)
    assert.match(readFileSync(path, 'utf8'), /useAppTheme/)
  }
})

test('lesson unlocks follow completion order', () => {
  const lessons = allLessons(CANTONESE_LEGACY_LIFE_COURSE)
  assert.equal(isLessonUnlocked(CANTONESE_LEGACY_LIFE_COURSE, lessons[0].id, []), true)
  assert.equal(isLessonUnlocked(CANTONESE_LEGACY_LIFE_COURSE, lessons[1].id, []), false)
  assert.equal(isLessonUnlocked(CANTONESE_LEGACY_LIFE_COURSE, lessons[1].id, [lessons[0].id]), true)
  assert.equal(isLessonUnlocked(CANTONESE_LEGACY_LIFE_COURSE, lessons[1].id, [lessons[1].id]), true)
  assert.equal(nextUnlockedLesson(CANTONESE_LEGACY_LIFE_COURSE, [] )?.id, lessons[0].id)
  assert.equal(nextUnlockedLesson(CANTONESE_LEGACY_LIFE_COURSE, [lessons[0].id])?.id, lessons[1].id)
})

test('all five completed legacy lessons remain replayable without the foundation record', () => {
  const lessons = allLessons(CANTONESE_LEGACY_LIFE_COURSE)
  assert.equal(lessons.length, 5)
  for (const lesson of lessons) assert.equal(isLessonUnlocked(CANTONESE_LEGACY_LIFE_COURSE, lesson.id, [lesson.id]), true)
  const courseScreen = readFileSync(join(process.cwd(), 'app/cantonese/course/[courseId].tsx'), 'utf8')
  const lessonScreen = readFileSync(join(process.cwd(), 'app/cantonese/lesson/[lessonId].tsx'), 'utf8')
  assert.match(courseScreen, /const unlocked = isCompleted \|\|/)
  assert.match(lessonScreen, /isLessonUnlocked\(lessonCourse/)
  assert.doesNotMatch(lessonScreen, /foundationRequired|foundationRepository/)
  assert.match(courseScreen, /已完成 · 重温课程/)
})

test('full-course review advances through all five completed lessons without granting first-time unlocks', () => {
  const lessons = allLessons(CANTONESE_LEGACY_LIFE_COURSE)
  const allCompleted = lessons.map((lesson) => lesson.id)
  for (let index = 0; index < lessons.length - 1; index += 1) {
    assert.equal(nextLessonInReview(CANTONESE_LEGACY_LIFE_COURSE, lessons[index].id, allCompleted)?.id, lessons[index + 1].id)
  }
  assert.equal(nextLessonInReview(CANTONESE_LEGACY_LIFE_COURSE, lessons[4].id, allCompleted), null)
  assert.equal(nextLessonInReview(CANTONESE_LEGACY_LIFE_COURSE, lessons[0].id, [lessons[0].id]), null)
  assert.equal(nextLessonInReview(CANTONESE_LEGACY_LIFE_COURSE, lessons[0].id, []), null)
  const courseScreen = readFileSync(join(process.cwd(), 'app/cantonese/course/[courseId].tsx'), 'utf8')
  const lessonScreen = readFileSync(join(process.cwd(), 'app/cantonese/lesson/[lessonId].tsx'), 'utf8')
  const resultScreen = readFileSync(join(process.cwd(), 'app/cantonese/result.tsx'), 'utf8')
  assert.match(courseScreen, /从第一课重温全套课程/)
  assert.match(lessonScreen, /mode: reviewing && mode === 'review' \? 'review' : 'single'/)
  assert.match(resultScreen, /nextLessonInReview\(/)
  assert.match(resultScreen, /继续重温下一课/)
})

test('replay result preserves first completion and one-time activity while updating review metrics', async () => {
  const storage = new MemoryDriver()
  const repository = createLearningProgressRepository('reviewer', storage)
  const lesson = allLessons(CANTONESE_LEGACY_LIFE_COURSE)[0]
  const first: LessonResultSnapshot = { courseId: CANTONESE_LEGACY_LIFE_COURSE.id, lessonId: lesson.id, lessonTitle: lesson.title, answeredCount: 5, exerciseCount: 5, correctCount: 4, wrongCount: 1, elapsedSeconds: 120, completedAt: '2026-09-23T04:00:00.000Z' }
  const original = await repository.completeLesson(lesson.id, first)
  assert.equal(original.lessonRecords?.[lesson.id].firstCompletedAt, first.completedAt)
  assert.equal(original.lessonRecords?.[lesson.id].bestScorePercent, 80)
  const replay: LessonResultSnapshot = { ...first, correctCount: 3, wrongCount: 2, completedAt: '2026-09-24T04:00:00.000Z' }
  const reviewed = await repository.completeLesson(lesson.id, replay)
  assert.equal(reviewed.lastResultKind, 'REVIEW')
  assert.equal(reviewed.lessonRecords?.[lesson.id].firstCompletedAt, first.completedAt)
  assert.equal(reviewed.lessonRecords?.[lesson.id].bestScorePercent, 80)
  assert.equal(reviewed.lessonRecords?.[lesson.id].lastReviewScorePercent, 60)
  assert.equal(reviewed.lessonRecords?.[lesson.id].lastStudiedAt, replay.completedAt)
  assert.equal(reviewed.lessonRecords?.[lesson.id].reviewCount, 1)
  assert.equal(reviewed.streakDays, original.streakDays)
  assert.equal(reviewed.activityLessonCount, original.activityLessonCount)
  assert.equal(reviewed.activityDay, original.activityDay)
  assert.equal((await repository.completeLesson(lesson.id, replay)).lessonRecords?.[lesson.id].reviewCount, 1)
  const reopened = createLearningProgressRepository('reviewer', storage)
  assert.equal((await reopened.getProgress()).lessonRecords?.[lesson.id].reviewCount, 1)
})

test('legacy completed lesson can persist a review session without clearing old progress', async () => {
  const storage = new MemoryDriver()
  const repository = createLearningProgressRepository('legacy-reviewer', storage)
  const lesson = allLessons(CANTONESE_LEGACY_LIFE_COURSE)[0]
  const store = new ChunkedLearningStore(storage, 'ecfc.learning.v1.legacy-reviewer')
  await store.write('progress', { completedLessonIds: [lesson.id], streakDays: 3, activityLessonCount: 2 })
  const snapshot: LessonSessionSnapshot = { lessonId: lesson.id, mode: 'REVIEW', currentExerciseIndex: 0, answers: [], startedAt: '2026-09-24T00:00:00.000Z', updatedAt: '2026-09-24T00:00:00.000Z' }
  await repository.saveSession(snapshot)
  assert.deepEqual(await createLearningProgressRepository('legacy-reviewer', storage).getSession(lesson.id), snapshot)
  assert.deepEqual((await repository.getProgress()).completedLessonIds, [lesson.id])
  assert.equal((await repository.getProgress()).lessonRecords, undefined)
  const replay: LessonResultSnapshot = { courseId: CANTONESE_LEGACY_LIFE_COURSE.id, lessonId: lesson.id, lessonTitle: lesson.title, answeredCount: 5, exerciseCount: 5, correctCount: 5, wrongCount: 0, elapsedSeconds: 120, completedAt: '2026-09-24T04:00:00.000Z' }
  const reviewed = await repository.completeLesson(lesson.id, replay)
  assert.equal(reviewed.lessonRecords?.[lesson.id].firstCompletedAt, null)
  assert.equal(reviewed.lessonRecords?.[lesson.id].reviewCount, 1)
  assert.equal(reviewed.activityLessonCount, 2)
})

test('Server lesson resume snapshots persist sequence position and selected answer by user', async () => {
  const storage = new MemoryDriver()
  const snapshot: LessonSessionSnapshot = {
    lessonId: 'lesson-05', currentExerciseIndex: 0, currentSequenceIndex: 4,
    selectedOptionsByQuestion: { question_05_02: ['option_b'] }, answers: [],
    startedAt: '2026-10-22T03:00:00.000Z', updatedAt: '2026-10-22T03:02:00.000Z',
  }
  const userA = createLearningProgressRepository('server-learner-a', storage)
  const userB = createLearningProgressRepository('server-learner-b', storage)
  await userA.saveSession(snapshot)
  assert.deepEqual(await createLearningProgressRepository('server-learner-a', storage).getSession('lesson-05'), snapshot)
  assert.equal(await userB.getSession('lesson-05'), null)
})

test('choice, match, and order evaluators distinguish correct and wrong responses', () => {
  const lesson = allLessons(CANTONESE_LEGACY_LIFE_COURSE)[0]
  const choice = lesson.exercises.find((exercise) => exercise.type === 'CHOICE')
  const match = lesson.exercises.find((exercise) => exercise.type === 'MATCH')
  const order = lesson.exercises.find((exercise) => exercise.type === 'ORDER')
  assert.ok(choice?.type === 'CHOICE')
  assert.ok(match?.type === 'MATCH')
  assert.ok(order?.type === 'ORDER')

  assert.equal(evaluateChoice(choice, choice.correctChoiceId).correct, true)
  const wrongChoice = choice.choices.find((item) => item.id !== choice.correctChoiceId)
  assert.equal(evaluateChoice(choice, wrongChoice?.id || '').correct, false)
  assert.ok(evaluateChoice(choice, wrongChoice?.id || '').correctAnswer.length > 0)

  assert.equal(evaluateMatchPair(match, match.pairs[0].id, match.pairs[0].id).correct, true)
  assert.equal(evaluateMatchPair(match, match.pairs[0].id, match.pairs[1].id).correct, false)
  assert.equal(evaluateOrder(order, order.answerTokenIds).correct, true)
  assert.equal(evaluateOrder(order, order.answerTokenIds.slice().reverse()).correct, false)
  assert.equal(scoredExerciseCorrect(true, match.id, [match.id]), false)
  assert.equal(scoredExerciseCorrect(true, match.id, []), true)
})

test('review selection prioritizes frequent and recent mistakes and caps at ten', () => {
  const records: MistakeRecord[] = Array.from({ length: 12 }, (_, index) => ({
    exerciseId: 'exercise-' + index,
    lessonId: 'lesson',
    knowledgeItemIds: [],
    wrongCount: index === 11 ? 5 : index === 10 ? 4 : 1,
    lastWrongAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
    lastCorrectAt: null,
    mastery: index === 9 ? 'MASTERED' : 'LEARNING',
    consecutiveCorrect: 0,
    lastWrongAnswer: '',
  }))
  const selected = selectReviewMistakes(records, 8)
  assert.equal(selected.length, 8)
  assert.equal(selected[0].exerciseId, 'exercise-11')
  assert.ok(selected.every((record) => record.mastery !== 'MASTERED'))
  assert.equal(selectReviewMistakes(records, 99).length, 10)
})

test('local repository persists resume, progress, mistakes, streak, and saved phrases per user', async () => {
  const driver = new MemoryDriver()
  const firstUser = createLearningProgressRepository('user-a', driver)
  const secondUser = createLearningProgressRepository('user-b', driver)
  const lesson = allLessons(CANTONESE_LEGACY_LIFE_COURSE)[0]
  const exercise = lesson.exercises[2]
  const startedAt = '2026-09-23T02:00:00.000Z'
  const snapshot: LessonSessionSnapshot = { lessonId: lesson.id, currentExerciseIndex: 4, answers: lesson.exercises.slice(0, 4).map((item) => ({ exerciseId: item.id, correct: true, answer: '完成', answeredAt: startedAt })), startedAt, updatedAt: startedAt }
  await firstUser.saveSession(snapshot)
  assert.deepEqual(await firstUser.getSession(lesson.id), snapshot)
  assert.equal(await secondUser.getSession(lesson.id), null)

  await firstUser.recordAnswer({ lessonId: lesson.id, exerciseId: exercise.id, knowledgeItemIds: exercise.knowledgeItemIds, correct: false, answer: '晚安', answeredAt: '2026-09-23T02:10:00.000Z' })
  const initialMistake = (await firstUser.getMistakes())[0]
  assert.equal(initialMistake.wrongCount, 1)
  assert.equal(initialMistake.mastery, 'LEARNING')
  assert.equal(initialMistake.lastWrongAnswer, '晚安')
  await firstUser.recordAnswer({ lessonId: lesson.id, exerciseId: exercise.id, knowledgeItemIds: exercise.knowledgeItemIds, correct: false, answer: '再见', answeredAt: '2026-09-23T02:10:30.000Z' })
  assert.equal((await firstUser.getMistakes())[0].wrongCount, 2)

  await firstUser.recordAnswer({ lessonId: lesson.id, exerciseId: exercise.id, knowledgeItemIds: exercise.knowledgeItemIds, correct: true, answer: '早上好', answeredAt: '2026-09-23T02:11:00.000Z' })
  assert.equal((await firstUser.getMistakes())[0].mastery, 'LEARNING')
  await firstUser.recordAnswer({ lessonId: lesson.id, exerciseId: exercise.id, knowledgeItemIds: exercise.knowledgeItemIds, correct: true, answer: '早上好', answeredAt: '2026-09-23T02:12:00.000Z' })
  assert.equal((await firstUser.getMistakes())[0].mastery, 'MASTERED')
  assert.equal((await secondUser.getMistakes()).length, 0)

  await firstUser.savePhrase('greeting_morning')
  await firstUser.savePhrase('greeting_morning')
  assert.equal((await firstUser.getSavedItems()).length, 1)
  assert.equal((await secondUser.getSavedItems()).length, 0)
  await firstUser.removePhrase('greeting_morning')
  assert.equal((await firstUser.getSavedItems()).length, 0)

  const completedAt = '2026-09-23T04:00:00.000Z'
  const result: LessonResultSnapshot = { courseId: CANTONESE_LEGACY_LIFE_COURSE.id, lessonId: lesson.id, lessonTitle: lesson.title, answeredCount: lesson.exercises.length, exerciseCount: lesson.exercises.length, correctCount: 6, wrongCount: 1, elapsedSeconds: 205, completedAt }
  const progress = await firstUser.completeLesson(lesson.id, result)
  assert.deepEqual(progress.completedLessonIds, [lesson.id])
  assert.equal(progress.streakDays, 1)
  assert.equal(progress.activityLessonCount, 1)
  assert.equal(await firstUser.getSession(lesson.id), null)
  assert.equal((await secondUser.getProgress()).completedLessonIds.length, 0)
  assert.equal((await createLearningProgressRepository('user-a', driver).getProgress()).completedLessonIds[0], lesson.id)
})

test('corrupt local records fall back safely without leaking data across users', async () => {
  const driver = new MemoryDriver()
  const store = new ChunkedLearningStore(driver, 'ecfc.learning.v1.user-a')
  const firstUser = createLearningProgressRepository('user-a', driver)
  const secondUser = createLearningProgressRepository('user-b', driver)
  await store.write('progress', { completedLessonIds: null, streakDays: 'broken', lastResult: { lessonId: 7 } })
  await store.write('mistakes', { broken: true })
  await store.write('saved', [null, { knowledgeItemId: 2 }, { knowledgeItemId: 'greeting_morning', savedAt: '2026-09-23T02:00:00.000Z' }])
  await store.write('session.lesson-01-hello', { lessonId: 'lesson-01-hello', currentExerciseIndex: 4, answers: [] })
  assert.deepEqual((await firstUser.getProgress()).completedLessonIds, [])
  assert.equal((await firstUser.getProgress()).streakDays, 0)
  assert.equal((await firstUser.getProgress()).lastResult, null)
  assert.deepEqual(await firstUser.getMistakes(), [])
  assert.equal((await firstUser.getSavedItems()).length, 1)
  assert.equal(await firstUser.getSession('lesson-01-hello'), null)
  assert.deepEqual(await secondUser.getSavedItems(), [])
  await store.write('progress', null)
  assert.deepEqual((await firstUser.getProgress()).completedLessonIds, [])
})

test('streak uses the ECFC Asia/Shanghai calendar day and only lesson completions advance it', () => {
  assert.equal(dateKeyForShanghai('2026-09-24T15:30:00.000Z'), '2026-09-24')
  assert.deepEqual(advanceStreak(2, '2026-09-23', '2026-09-24T15:30:00.000Z'), { streakDays: 3, lastCompletedDay: '2026-09-24' })
  assert.deepEqual(advanceStreak(3, '2026-09-24', '2026-09-24T16:30:00.000Z'), { streakDays: 4, lastCompletedDay: '2026-09-25' })
})

test('home streak display expires after a missed Shanghai calendar day', () => {
  assert.equal(visibleStreakDays(7, '2026-09-24', '2026-09-25T03:00:00.000Z'), 7)
  assert.equal(visibleStreakDays(7, '2026-09-23', '2026-09-25T03:00:00.000Z'), 0)
  assert.equal(visibleStreakDays(0, null, '2026-09-25T03:00:00.000Z'), 0)
})

test('audio slots never pretend a missing recording is playable', () => {
  assert.equal(isLocalCourseAudioAvailable('life.greeting.morning'), false)
  assert.equal(resolveLocalCourseAudio('life.greeting.morning'), null)
  assert.equal(resolveLocalCourseAudio('unknown.audio'), null)
  const lesson = allLessons(CANTONESE_LEGACY_LIFE_COURSE)[0]
  const listening = { id: 'test-listen', type: 'LISTEN_CHOICE' as const, prompt: '听录音选择', knowledgeItemIds: ['greeting_morning'], audioId: 'life.greeting.morning', choices: [{ id: 'morning', text: '早晨' }, { id: 'bye', text: '拜拜' }], correctChoiceId: 'morning' }
  const withListening = { ...lesson, exercises: [...lesson.exercises, listening] }
  assert.equal(playableExercises(withListening).length, lesson.exercises.length)
  assert.equal(playableExercises(withListening, () => true).length, lesson.exercises.length + 1)
})
