import type { Course, LearningExercise, Lesson, LessonResultSnapshot, MistakeRecord } from './domain'
import { isLocalCourseAudioAvailable } from './audio/catalog'

export function playableExercises(lesson: Lesson, hasAudio: (audioId: string) => boolean = isLocalCourseAudioAvailable): LearningExercise[] {
  return lesson.exercises.filter((exercise) => exercise.type !== 'LISTEN_CHOICE' || hasAudio(exercise.audioId))
}

export function scoredExerciseCorrect(finalAnswerCorrect: boolean, exerciseId: string, wrongExerciseIds: readonly string[] = []) {
  return finalAnswerCorrect && !wrongExerciseIds.includes(exerciseId)
}

export function correctAnswerForExercise(exercise: LearningExercise, course: Course): string {
  if (exercise.type === 'INTRO') return course.knowledgeItems.find((item) => item.id === exercise.knowledgeItemId)?.text || ''
  if (exercise.type === 'CHOICE' || exercise.type === 'LISTEN_CHOICE') return exercise.choices.find((choice) => choice.id === exercise.correctChoiceId)?.text || ''
  if (exercise.type === 'MATCH') return exercise.pairs.map((pair) => pair.left + ' — ' + pair.right).join('；')
  if (exercise.type === 'ORDER') {
    const tokens = new Map(exercise.tokens.map((token) => [token.id, token.text]))
    return exercise.answerTokenIds.map((id) => tokens.get(id) || '').join('')
  }
  if (exercise.type === 'TYPE') return exercise.correctAnswer
  return exercise.modelText
}

export function allLessons(course: Course): Lesson[] {
  return course.units.slice().sort((a, b) => a.order - b.order).flatMap((unit) => unit.lessons.slice().sort((a, b) => a.order - b.order))
}

export function findLesson(course: Course, lessonId: string) {
  for (const unit of course.units) {
    const lesson = unit.lessons.find((candidate) => candidate.id === lessonId)
    if (lesson) return { unit, lesson }
  }
  return null
}

export function isLessonUnlocked(course: Course, lessonId: string, completedLessonIds: readonly string[]) {
  const lessons = allLessons(course)
  const index = lessons.findIndex((lesson) => lesson.id === lessonId)
  if (index < 0) return false
  return index === 0 || completedLessonIds.includes(lessonId) || completedLessonIds.includes(lessons[index - 1].id)
}

export function nextUnlockedLesson(course: Course, completedLessonIds: readonly string[]) {
  return allLessons(course).find((lesson) => !completedLessonIds.includes(lesson.id) && isLessonUnlocked(course, lesson.id, completedLessonIds)) || null
}

export function nextLessonInReview(course: Course, currentLessonId: string, completedLessonIds: readonly string[]) {
  const lessons = allLessons(course)
  const index = lessons.findIndex((lesson) => lesson.id === currentLessonId)
  if (index < 0 || !completedLessonIds.includes(currentLessonId)) return null
  const next = lessons[index + 1]
  return next && completedLessonIds.includes(next.id) ? next : null
}

export function evaluateChoice(exercise: Extract<LearningExercise, { type: 'CHOICE' | 'LISTEN_CHOICE' }>, choiceId: string) {
  const selected = exercise.choices.find((choice) => choice.id === choiceId)
  const correct = exercise.choices.find((choice) => choice.id === exercise.correctChoiceId)
  return {
    correct: choiceId === exercise.correctChoiceId,
    answer: selected?.text || '',
    correctAnswer: correct?.text || '',
    explanation: exercise.explanation,
  }
}

export function evaluateOrder(exercise: Extract<LearningExercise, { type: 'ORDER' }>, selectedIds: readonly string[]) {
  const correct = exercise.answerTokenIds.length === selectedIds.length && exercise.answerTokenIds.every((id, index) => selectedIds[index] === id)
  const tokenText = new Map(exercise.tokens.map((token) => [token.id, token.text]))
  return {
    correct,
    answer: selectedIds.map((id) => tokenText.get(id) || '').join(''),
    correctAnswer: exercise.answerTokenIds.map((id) => tokenText.get(id) || '').join(''),
  }
}

export function evaluateMatchPair(exercise: Extract<LearningExercise, { type: 'MATCH' }>, leftId: string, rightId: string) {
  const pair = exercise.pairs.find((candidate) => candidate.id === leftId)
  const selectedRight = exercise.pairs.find((candidate) => candidate.id === rightId)
  return {
    correct: Boolean(pair && selectedRight && pair.id === selectedRight.id),
    answer: (pair?.left || '') + ' — ' + (selectedRight?.right || ''),
    correctAnswer: (pair?.left || '') + ' — ' + (pair?.right || ''),
  }
}

export function selectReviewMistakes(records: readonly MistakeRecord[], maxItems = 8): MistakeRecord[] {
  const limit = Math.max(5, Math.min(10, Math.floor(maxItems)))
  return records
    .filter((record) => record.mastery !== 'MASTERED')
    .slice()
    .sort((a, b) => b.wrongCount - a.wrongCount || Date.parse(b.lastWrongAt) - Date.parse(a.lastWrongAt))
    .slice(0, limit)
}

export function dateKeyForShanghai(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const year = parts.find((part) => part.type === 'year')?.value || '1970'
  const month = parts.find((part) => part.type === 'month')?.value || '01'
  const day = parts.find((part) => part.type === 'day')?.value || '01'
  return year + '-' + month + '-' + day
}

function dayNumber(dayKey: string) {
  const parts = dayKey.split('-').map(Number)
  return Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000
}

export function visibleStreakDays(current: number, lastDay: string | null, asOf: string | Date = new Date()) {
  if (!lastDay) return 0
  const today = dateKeyForShanghai(asOf)
  const elapsedDays = dayNumber(today) - dayNumber(lastDay)
  return elapsedDays >= 0 && elapsedDays <= 1 ? Math.max(0, current) : 0
}

export function advanceStreak(current: number, lastDay: string | null, completedAt: string) {
  const today = dateKeyForShanghai(completedAt)
  if (lastDay === today) return { streakDays: Math.max(1, current), lastCompletedDay: today }
  if (lastDay && dayNumber(today) - dayNumber(lastDay) === 1) return { streakDays: Math.max(0, current) + 1, lastCompletedDay: today }
  return { streakDays: 1, lastCompletedDay: today }
}

export function makeLessonResult(input: {
  courseId: string
  lesson: Lesson
  answers: readonly { correct: boolean }[]
  startedAt: string
  completedAt: string
  exerciseCount?: number
}): LessonResultSnapshot {
  const correctCount = input.answers.filter((answer) => answer.correct).length
  const answeredCount = input.answers.length
  const elapsedSeconds = Math.max(0, Math.round((Date.parse(input.completedAt) - Date.parse(input.startedAt)) / 1000))
  return {
    courseId: input.courseId,
    lessonId: input.lesson.id,
    lessonTitle: input.lesson.title,
    answeredCount,
    exerciseCount: input.exerciseCount ?? input.lesson.exercises.length,
    correctCount,
    wrongCount: Math.max(0, answeredCount - correctCount),
    elapsedSeconds,
    completedAt: input.completedAt,
  }
}
