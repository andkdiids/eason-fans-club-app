import { ChunkedLearningStore, type LearningKeyValueDriver } from './repository-core'
import {
  LOCAL_CANTONESE_V2_ANSWER_KEY,
  LOCAL_CANTONESE_V2_COURSE,
} from './local-v2-content'
import { getQuestionOptions, type CantoneseProgressAction, type CantoneseServerProgress } from './server-course'

export type LocalV2Mastery = 'NEW' | 'LEARNING' | 'MASTERED'

export type LocalV2QuestionProgress = {
  attemptCount: number
  correctCount: number
  wrongCount: number
  consecutiveCorrect: number
  mastery: LocalV2Mastery
  lastWrongAnswer: string[]
  lastWrongAt: string | null
  lastCorrectAt: string | null
  lastAnsweredAt: string | null
}

export type LocalV2LessonProgress = {
  lessonId: string
  state: 'LOCKED' | 'AVAILABLE' | 'COMPLETED'
  startedAt: string | null
  teachingCompletedAt: string | null
  questionsCompletedAt: string | null
  completedAt: string | null
  answeredQuestionIds: string[]
  answerCorrectByQuestion: Record<string, boolean>
  correctAttemptCount: number
}

export type LocalV2ProgressState = {
  version: 1
  lessons: Record<string, LocalV2LessonProgress>
  questions: Record<string, LocalV2QuestionProgress>
}

export class LocalV2ProgressError extends Error {
  constructor(readonly code: string) {
    super(code)
    this.name = 'LocalV2ProgressError'
  }
}

const lessons = [...LOCAL_CANTONESE_V2_COURSE.lessons].sort((a, b) => a.sortOrder - b.sortOrder)
const lessonIds = new Set(lessons.map((lesson) => lesson.id))
const questionById = new Map(lessons.flatMap((lesson) => lesson.questions.map((question) => [question.id, { lesson, question }] as const)))
const gradeableIdsByLesson = new Map(lessons.map((lesson) => [
  lesson.id,
  lesson.questions.filter((question) => Object.prototype.hasOwnProperty.call(LOCAL_CANTONESE_V2_ANSWER_KEY, question.id)).map((question) => question.id),
]))
const emptyQuestionProgress = (): LocalV2QuestionProgress => ({
  attemptCount: 0,
  correctCount: 0,
  wrongCount: 0,
  consecutiveCorrect: 0,
  mastery: 'NEW',
  lastWrongAnswer: [],
  lastWrongAt: null,
  lastCorrectAt: null,
  lastAnsweredAt: null,
})

export function createEmptyLocalV2Progress(): LocalV2ProgressState {
  const nextLessons = Object.fromEntries(lessons.map((lesson, index) => [lesson.id, {
    lessonId: lesson.id,
    state: index === 0 ? 'AVAILABLE' : 'LOCKED',
    startedAt: null,
    teachingCompletedAt: null,
    questionsCompletedAt: null,
    completedAt: null,
    answeredQuestionIds: [],
    answerCorrectByQuestion: {},
    correctAttemptCount: 0,
  } satisfies LocalV2LessonProgress]))
  const questions = Object.fromEntries(Object.keys(LOCAL_CANTONESE_V2_ANSWER_KEY).map((questionId) => [questionId, emptyQuestionProgress()]))
  return { version: 1, lessons: nextLessons, questions }
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function safeTime(value: unknown) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null
}

function safeCount(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0
}

function uniqueKnownQuestions(value: unknown, lessonId: string) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && questionById.get(id)?.lesson.id === lessonId && Object.prototype.hasOwnProperty.call(LOCAL_CANTONESE_V2_ANSWER_KEY, id)))]
}

export function parseLocalV2Progress(value: unknown): LocalV2ProgressState {
  const fallback = createEmptyLocalV2Progress()
  const root = record(value)
  if (!root || root.version !== 1) return fallback
  const rawLessons = record(root.lessons)
  const rawQuestions = record(root.questions)
  if (!rawLessons || !rawQuestions) return fallback

  const nextLessons: Record<string, LocalV2LessonProgress> = {}
  let prerequisitesCompleted = true
  for (const lesson of lessons) {
    const raw = record(rawLessons[lesson.id])
    const completedAt = safeTime(raw?.completedAt)
    const teachingCompletedAt = safeTime(raw?.teachingCompletedAt)
    const questionsCompletedAt = safeTime(raw?.questionsCompletedAt)
    const complete: boolean = Boolean(prerequisitesCompleted && completedAt && teachingCompletedAt && questionsCompletedAt)
    const state: LocalV2LessonProgress['state'] = complete ? 'COMPLETED' : prerequisitesCompleted ? 'AVAILABLE' : 'LOCKED'
    const answeredQuestionIds = uniqueKnownQuestions(raw?.answeredQuestionIds, lesson.id)
    const rawAnswers = record(raw?.answerCorrectByQuestion)
    const answerCorrectByQuestion: Record<string, boolean> = {}
    for (const [questionId, result] of Object.entries(rawAnswers ?? {})) {
      if (questionById.get(questionId)?.lesson.id === lesson.id && typeof result === 'boolean') {
        answerCorrectByQuestion[questionId] = result
      }
    }
    nextLessons[lesson.id] = {
      lessonId: lesson.id,
      state,
      startedAt: safeTime(raw?.startedAt),
      teachingCompletedAt: prerequisitesCompleted ? teachingCompletedAt : null,
      questionsCompletedAt: prerequisitesCompleted ? questionsCompletedAt : null,
      completedAt: complete ? completedAt : null,
      answeredQuestionIds,
      answerCorrectByQuestion,
      correctAttemptCount: safeCount(raw?.correctAttemptCount),
    }
    prerequisitesCompleted = complete
  }

  const questions = Object.fromEntries(Object.keys(LOCAL_CANTONESE_V2_ANSWER_KEY).map((questionId) => {
    const raw = record(rawQuestions[questionId])
    const mastery = raw?.mastery === 'MASTERED' || raw?.mastery === 'LEARNING' ? raw.mastery : 'NEW'
    return [questionId, {
      attemptCount: safeCount(raw?.attemptCount),
      correctCount: safeCount(raw?.correctCount),
      wrongCount: safeCount(raw?.wrongCount),
      consecutiveCorrect: safeCount(raw?.consecutiveCorrect),
      mastery,
      lastWrongAnswer: Array.isArray(raw?.lastWrongAnswer) ? raw.lastWrongAnswer.filter((item): item is string => typeof item === 'string').slice(0, 8) : [],
      lastWrongAt: safeTime(raw?.lastWrongAt),
      lastCorrectAt: safeTime(raw?.lastCorrectAt),
      lastAnsweredAt: safeTime(raw?.lastAnsweredAt),
    } satisfies LocalV2QuestionProgress]
  }))
  return { version: 1, lessons: nextLessons, questions }
}

export function toLocalOnlyProgress(value: unknown): CantoneseServerProgress {
  const state = parseLocalV2Progress(value)
  return {
    source: 'LOCAL_ONLY',
    contractValid: true,
    lessons: lessons.map((lesson, index) => {
      const progress = state.lessons[lesson.id]
      return {
        lessonId: lesson.id,
        lessonNumber: lesson.lessonNumber,
        prerequisiteLessonId: lesson.prerequisiteLessonId,
        state: progress.state,
        startedAt: progress.startedAt,
        teachingCompletedAt: progress.teachingCompletedAt,
        questionsCompletedAt: progress.questionsCompletedAt,
        completedAt: progress.completedAt,
        answeredQuestionIds: progress.answeredQuestionIds,
        answeredQuestionCount: progress.answeredQuestionIds.length,
        correctAttemptCount: progress.correctAttemptCount,
        correctQuestionCount: Object.values(progress.answerCorrectByQuestion).filter(Boolean).length,
        wrongQuestionCount: Object.values(progress.answerCorrectByQuestion).filter((correct) => !correct).length,
      }
    }),
  }
}

export function transitionLocalV2Progress(value: unknown, lessonId: string, action: CantoneseProgressAction, now = new Date().toISOString()): LocalV2ProgressState {
  const state = parseLocalV2Progress(value)
  const lesson = lessons.find((item) => item.id === lessonId)
  if (!lesson || !lessonIds.has(lessonId)) throw new LocalV2ProgressError('LESSON_NOT_RELEASED')
  const current = state.lessons[lessonId]
  if (action === 'START') {
    if (current.state === 'LOCKED') throw new LocalV2ProgressError('LESSON_LOCKED')
    if (current.state !== 'COMPLETED') current.startedAt = current.startedAt ?? now
    return state
  }
  if (current.state === 'LOCKED') throw new LocalV2ProgressError('LESSON_LOCKED')
  if (!current.startedAt && current.state !== 'COMPLETED') throw new LocalV2ProgressError('LESSON_NOT_STARTED')
  if (action === 'TEACHING_COMPLETE') {
    current.teachingCompletedAt = current.teachingCompletedAt ?? now
    return state
  }
  if (!current.teachingCompletedAt) throw new LocalV2ProgressError('TEACHING_NOT_COMPLETE')
  if (action === 'QUESTIONS_COMPLETE') {
    const required = gradeableIdsByLesson.get(lessonId) ?? []
    if (!required.every((id) => current.answeredQuestionIds.includes(id))) throw new LocalV2ProgressError('LEARNING_PARTS_INCOMPLETE')
    current.questionsCompletedAt = current.questionsCompletedAt ?? now
    return state
  }
  if (!current.questionsCompletedAt) throw new LocalV2ProgressError('LEARNING_PARTS_INCOMPLETE')
  current.completedAt = current.completedAt ?? now
  current.state = 'COMPLETED'
  const nextIndex = lessons.findIndex((item) => item.id === lessonId) + 1
  const nextLesson = lessons[nextIndex]
  if (nextLesson && state.lessons[nextLesson.id].state === 'LOCKED') state.lessons[nextLesson.id].state = 'AVAILABLE'
  return state
}

function sameAnswers(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && [...left].sort().every((id, index) => id === [...right].sort()[index])
}

export function recordLocalV2Answer(value: unknown, questionId: string, selectedOptionIds: readonly string[], now = new Date().toISOString()): { progress: LocalV2ProgressState; lessonId: string; correct: boolean; answer: string; correctAnswer: string; explanation: string | null } {
  const target = questionById.get(questionId)
  const answerKey = LOCAL_CANTONESE_V2_ANSWER_KEY[questionId]
  if (!target || !answerKey) throw new LocalV2ProgressError('QUESTION_NOT_FOUND')
  if (!selectedOptionIds.length) throw new LocalV2ProgressError('ANSWER_REQUIRED')
  const options = getQuestionOptions(target.question.options)
  if (!selectedOptionIds.every((id) => options.some((option) => option.id === id))) throw new LocalV2ProgressError('INVALID_ANSWER')
  const state = parseLocalV2Progress(value)
  const lessonProgress = state.lessons[target.lesson.id]
  if (lessonProgress.state === 'LOCKED') throw new LocalV2ProgressError('LESSON_LOCKED')
  const correct = sameAnswers(selectedOptionIds, answerKey)
  const questionProgress = state.questions[questionId] ?? emptyQuestionProgress()
  questionProgress.attemptCount += 1
  questionProgress.lastAnsweredAt = now
  if (correct) {
    questionProgress.correctCount += 1
    questionProgress.consecutiveCorrect += 1
    questionProgress.lastCorrectAt = now
    if (questionProgress.consecutiveCorrect >= 2) questionProgress.mastery = 'MASTERED'
    else if (questionProgress.wrongCount > 0) questionProgress.mastery = 'LEARNING'
  } else {
    questionProgress.wrongCount += 1
    questionProgress.consecutiveCorrect = 0
    questionProgress.mastery = 'LEARNING'
    questionProgress.lastWrongAt = now
    questionProgress.lastWrongAnswer = [...selectedOptionIds]
  }
  state.questions[questionId] = questionProgress
  if (!lessonProgress.answeredQuestionIds.includes(questionId)) lessonProgress.answeredQuestionIds.push(questionId)
  lessonProgress.answerCorrectByQuestion[questionId] = correct
  if (correct) lessonProgress.correctAttemptCount += 1
  const labels = (ids: readonly string[]) => ids.map((id) => options.find((option) => option.id === id)?.label ?? id).join(' / ')
  return {
    progress: state,
    lessonId: target.lesson.id,
    correct,
    answer: labels(selectedOptionIds),
    correctAnswer: labels(answerKey),
    explanation: target.question.explanation,
  }
}

export function getLocalV2ReviewQueue(
  value: unknown,
  filter: 'DUE' | 'MASTERED' | 'ALL' = 'DUE',
  limit = 8,
  questionId?: string,
  offset = 0,
) {
  const state = parseLocalV2Progress(value)
  const items = Object.entries(state.questions)
    .filter(([, progress]) => progress.wrongCount > 0)
    .filter(([id, progress]) => !questionId || id === questionId)
    .filter(([, progress]) => filter === 'ALL' || (filter === 'MASTERED' ? progress.mastery === 'MASTERED' : progress.mastery !== 'MASTERED'))
    .map(([id, progress]) => {
      const target = questionById.get(id)
      if (!target) return null
      const options = getQuestionOptions(target.question.options).map((option) => ({ id: option.id, text: option.label }))
      const knowledgeContent = target.question.prerequisiteContentIds
        .map((contentId) => target.lesson.content.find((content) => content.id === contentId))
        .filter((content) => content !== undefined)
      if (!knowledgeContent.length && target.question.audioId) {
        const content = target.lesson.content.find((item) => item.audioId === target.question.audioId)
        if (content) knowledgeContent.push(content)
      }
      return {
        questionId: id,
        lessonId: target.lesson.id,
        audioId: knowledgeContent.map((content) => content.audioId).find((audioId) => Boolean(audioId)) ?? null,
        type: target.question.type,
        prompt: target.question.prompt,
        options,
        correctAnswer: [...(LOCAL_CANTONESE_V2_ANSWER_KEY[id] ?? [])],
        explanation: target.question.explanation ?? '',
        knowledge: knowledgeContent.map((content) => ({
          text: content.displayText ?? content.title ?? content.body,
          jyutping: content.jyutping,
          meaning: content.translation,
          audioId: content.audioId,
        })),
        lastWrongAnswer: progress.lastWrongAnswer.map((answerId) => options.find((option) => option.id === answerId)?.text ?? answerId),
        attemptCount: progress.attemptCount,
        correctCount: progress.correctCount,
        wrongCount: progress.wrongCount,
        consecutiveCorrect: progress.consecutiveCorrect,
        mastery: progress.mastery,
        lastWrongAt: progress.lastWrongAt,
        lastCorrectAt: progress.lastCorrectAt,
        lastAnsweredAt: progress.lastAnsweredAt,
        source: 'LOCAL_ONLY' as const,
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((left, right) => right.wrongCount - left.wrongCount || (right.lastWrongAt ?? '').localeCompare(left.lastWrongAt ?? '') || left.questionId.localeCompare(right.questionId))
  const start = Math.max(0, Math.floor(offset))
  const count = Math.max(1, Math.min(50, Math.floor(limit)))
  return items.slice(start, start + count)
}

export function createLocalCantoneseV2Repository(userId: string, driver: LearningKeyValueDriver) {
  if (!userId.trim()) throw new LocalV2ProgressError('UNAUTHENTICATED')
  const userKey = encodeURIComponent(userId).replace(/[^A-Za-z0-9._-]/g, '_')
  const store = new ChunkedLearningStore(driver, 'cantonese-v2-local-v1-' + userKey)
  const read = async () => parseLocalV2Progress(await store.read('progress', createEmptyLocalV2Progress()))
  const write = async (value: LocalV2ProgressState) => store.write('progress', parseLocalV2Progress(value))
  let mutationQueue: Promise<unknown> = Promise.resolve()
  const mutate = <T>(operation: () => Promise<T>) => {
    const next = mutationQueue.catch(() => undefined).then(operation)
    mutationQueue = next
    return next
  }
  return {
    getState: read,
    getProgress: async () => toLocalOnlyProgress(await read()),
    updateLesson: (lessonId: string, action: CantoneseProgressAction, now?: string) => mutate(async () => {
      const state = transitionLocalV2Progress(await read(), lessonId, action, now)
      await write(state)
      return toLocalOnlyProgress(state)
    }),
    submitAnswer: (questionId: string, selectedOptionIds: readonly string[], now?: string) => mutate(async () => {
      const result = recordLocalV2Answer(await read(), questionId, selectedOptionIds, now)
      await write(result.progress)
      return { ...result, progress: toLocalOnlyProgress(result.progress) }
    }),
    getReviewQueue: async (filter: 'DUE' | 'MASTERED' | 'ALL' = 'DUE', limit = 8, questionId?: string, offset = 0) =>
      getLocalV2ReviewQueue(await read(), filter, limit, questionId, offset),
  }
}
