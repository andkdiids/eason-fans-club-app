import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { CANTONESE_BEGINNER_COURSE, CANTONESE_LEGACY_LIFE_COURSE, CANTONESE_LOCAL_COURSES } from '../src/features/cantonese/content'
import { allLessons } from '../src/features/cantonese/engine'
import { groupCantoneseLessonsByUnit } from '../src/features/cantonese/course-units'
import { FOUNDATION_TONES } from '../src/features/cantonese/foundation'
import { CANTONESE_FOUNDATION_LESSON_IDS } from '../src/features/cantonese/tone-foundation-course'
import { validateCourse } from '../src/features/cantonese/schema'
import { LOCAL_CANTONESE_V2_COURSE } from '../src/features/cantonese/local-v2-content'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('beginner is the six lesson tone foundation while legacy life lessons and IDs remain available', () => {
  assert.equal(CANTONESE_BEGINNER_COURSE.title, '粤语入门')
  const lessons = allLessons(CANTONESE_BEGINNER_COURSE)
  assert.deepEqual(lessons.map((lesson) => lesson.id), CANTONESE_FOUNDATION_LESSON_IDS)
  assert.deepEqual(lessons.map((lesson) => lesson.title), ['九声六调是什么', '六个舒声调', '三个入声', '听辨九声六调', '声调组合', '发音综合练习'])
  assert.ok(lessons.every((lesson) => lesson.exercises.length >= 6 && lesson.exercises.length <= 10))
  assert.equal(CANTONESE_BEGINNER_COURSE.contentStatus, 'CONTENT_REVIEW_REQUIRED')
  assert.deepEqual(validateCourse(CANTONESE_BEGINNER_COURSE, (audioId) => existsSync(join(process.cwd(), 'assets/cantonese-v2/audio/foundation', audioId + '.mp3'))), [])
  const firstLesson = lessons[0]
  const firstQuizIndex = firstLesson.exercises.findIndex((exercise) => exercise.type === 'CHOICE')
  assert.equal(firstLesson.exercises[0]?.type, 'INTRO')
  assert.ok(firstQuizIndex >= 4)
  assert.ok(firstLesson.exercises.slice(0, firstQuizIndex).every((exercise) => exercise.type === 'INTRO'))
  assert.equal(FOUNDATION_TONES.length, 9)
  assert.equal(CANTONESE_LEGACY_LIFE_COURSE.id, 'cantonese-beginner-life')
  assert.deepEqual(allLessons(CANTONESE_LEGACY_LIFE_COURSE).map((lesson) => lesson.id), [
    'lesson-01-hello', 'lesson-02-pronouns', 'lesson-03-my-name', 'lesson-04-is-or-not', 'lesson-05-review',
  ])
  assert.ok(CANTONESE_LOCAL_COURSES.includes(CANTONESE_LEGACY_LIFE_COURSE))
  const listeningExercises = lessons[3].exercises.filter((exercise) => exercise.type === 'LISTEN_CHOICE')
  assert.equal(listeningExercises.length, 6)
  assert.ok(listeningExercises.every((exercise) => exercise.type === 'LISTEN_CHOICE' && existsSync(join(process.cwd(), 'assets/cantonese-v2/audio/foundation', exercise.audioId + '.mp3'))))
  const home = source('app/cantonese/index.tsx')
  const course = source('app/cantonese/course/[courseId].tsx')
  const review = source('app/cantonese/review.tsx')
  const mistakes = source('app/cantonese/mistakes.tsx')
  const saved = source('app/cantonese/saved.tsx')
  const lesson = source('app/cantonese/lesson/[lessonId].tsx')
  assert.match(home, /CANTONESE_BEGINNER_COURSE/)
  assert.match(home, /\/cantonese\/course\/\[courseId\]/)
  assert.match(course, /CANTONESE_LOCAL_COURSES/)
  assert.match(lesson, /ToneContourChart/)
  assert.match(review, /CANTONESE_LOCAL_COURSES/)
  assert.match(mistakes, /CANTONESE_LOCAL_COURSES/)
  assert.match(saved, /CANTONESE_LOCAL_COURSES/)
  assert.doesNotMatch(home, /BetaGateScreen|BetaAccessProvider/)
})

test('V2 lessons remain grouped into compact units without dropping any lesson', () => {
  const groups = groupCantoneseLessonsByUnit(LOCAL_CANTONESE_V2_COURSE.lessons)
  assert.deepEqual(groups.map((group) => [group.title, group.lessons.map((lesson) => lesson.id)]), [
    ['第一次讲粤语', ['lesson-01', 'lesson-02', 'lesson-03', 'lesson-04']],
    ['日常见面', ['lesson-05']],
    ['出街', ['lesson-06']],
    ['食饭啦', ['lesson-07']],
  ])
  const allIds = groups.flatMap((group) => group.lessons.map((lesson) => lesson.id))
  assert.equal(new Set(allIds).size, 7)
  assert.deepEqual(allIds, LOCAL_CANTONESE_V2_COURSE.lessons.map((lesson) => lesson.id))
})

test('the preserved local lesson engine is available in Release routes', () => {
  const course = source('app/cantonese/course/[courseId].tsx')
  const lesson = source('app/cantonese/lesson/[lessonId].tsx')
  const result = source('app/cantonese/result.tsx')
  const review = source('app/cantonese/review.tsx')
  const mistakes = source('app/cantonese/mistakes.tsx')
  const saved = source('app/cantonese/saved.tsx')
  assert.doesNotMatch(course + lesson, /isLocalCantoneseFixtureEnabled|LocalFixtureUnavailable/)
  assert.match(course, /CANTONESE_LOCAL_COURSES/)
  assert.match(lesson, /createLearningProgressRepository/)
  assert.match(result, /mode === 'single' \|\| mode === 'review'/)
  assert.match(review, /source === 'LEGACY_LOCAL'/)
  assert.match(mistakes, /source === 'LEGACY_LOCAL'/)
  assert.doesNotMatch(saved, /isLocalCantoneseFixtureEnabled|LocalFixtureUnavailable/)
})
