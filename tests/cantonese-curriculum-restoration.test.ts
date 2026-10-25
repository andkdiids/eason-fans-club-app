import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { CANTONESE_BEGINNER_COURSE, CANTONESE_LEGACY_LIFE_COURSE } from '../src/features/cantonese/content'
import { groupCantoneseLessonsByUnit } from '../src/features/cantonese/course-units'
import { FOUNDATION_TONES } from '../src/features/cantonese/foundation'
import { LOCAL_CANTONESE_V2_COURSE } from '../src/features/cantonese/local-v2-content'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('the original beginner course restores six-tone teaching followed by its five historical life lessons', () => {
  assert.equal(CANTONESE_BEGINNER_COURSE.title, '粤语入门')
  assert.equal(CANTONESE_BEGINNER_COURSE.subtitle, '生活里常用的几句话')
  assert.equal(CANTONESE_BEGINNER_COURSE.units[0]?.title, '第一次讲粤语')
  assert.deepEqual(CANTONESE_BEGINNER_COURSE.units[0]?.lessons.map((lesson) => lesson.title), ['你好', '我、你、佢', '我叫……', '係 / 唔係', '综合复习'])
  assert.equal(CANTONESE_LEGACY_LIFE_COURSE.units[0]?.title, '第一次讲粤语')
  assert.equal(CANTONESE_BEGINNER_COURSE.knowledgeItems, CANTONESE_LEGACY_LIFE_COURSE.knowledgeItems)
  assert.deepEqual(CANTONESE_LEGACY_LIFE_COURSE.units[0]?.lessons.map((lesson) => lesson.title), ['你好', '我、你、佢', '我叫……', '係 / 唔係', '综合复习'])
  assert.equal(FOUNDATION_TONES.length, 9)
  const home = source('app/cantonese/index.tsx')
  const course = source('app/cantonese/course/[courseId].tsx')
  const review = source('app/cantonese/review.tsx')
  const mistakes = source('app/cantonese/mistakes.tsx')
  const saved = source('app/cantonese/saved.tsx')
  const legacyLesson = source('app/cantonese/lesson/[lessonId].tsx')
  assert.match(home, /CANTONESE_BEGINNER_COURSE/)
  assert.match(home, /\/cantonese\/course\/\[courseId\]/)
  assert.match(home, /\/cantonese\/foundation/)
  assert.match(home, /6课 · 含九声六调/)
  assert.match(course, /FOUNDATION_TITLE/)
  assert.match(course, /const totalLessons = 1 \+ course\.units\.reduce/)
  assert.match(review, /CANTONESE_LEGACY_LIFE_COURSE/)
  assert.match(mistakes, /CANTONESE_LEGACY_LIFE_COURSE/)
  assert.match(saved, /CANTONESE_BEGINNER_COURSE\.knowledgeItems/)
  assert.match(legacyLesson, /!alreadyCompleted && !storedSession/)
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
  assert.match(course, /CANTONESE_BEGINNER_COURSE/)
  assert.match(lesson, /createLearningProgressRepository/)
  assert.match(result, /mode === 'single' \|\| mode === 'review'/)
  assert.match(review, /source === 'LEGACY_LOCAL'/)
  assert.match(mistakes, /source === 'LEGACY_LOCAL'/)
  assert.doesNotMatch(saved, /isLocalCantoneseFixtureEnabled|LocalFixtureUnavailable/)
})
