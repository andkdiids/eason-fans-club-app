import type { LessonResultSnapshot } from './domain'

export const FOUNDATION_MNEMONIC = '番茄酱牛腩面不吃辣'
export const FOUNDATION_LESSON_ID = 'foundation.nine-tones'
export const FOUNDATION_TITLE = '第一课 · 九声六调'

export type FoundationTone = {
  character: string
  jyutping: string
  tone: 1 | 2 | 3 | 4 | 5 | 6
  category: string
  audioId: string
  description: string
  entering?: true
}

// CONTENT_REVIEW_REQUIRED: the supplied mnemonic and readings need human Cantonese review.
export const FOUNDATION_TONES: readonly FoundationTone[] = [
  { character: '番', jyutping: 'faan1', tone: 1, category: '阴平', audioId: 'foundation.tone.faan1', description: '高而平，保持音高。' },
  { character: '茄', jyutping: 'ke2', tone: 2, category: '阴上', audioId: 'foundation.tone.ke2', description: '从中间向上扬。' },
  { character: '酱', jyutping: 'zoeng3', tone: 3, category: '阴去', audioId: 'foundation.tone.zoeng3', description: '在中间音高保持平稳。' },
  { character: '牛', jyutping: 'ngau4', tone: 4, category: '阳平', audioId: 'foundation.tone.ngau4', description: '从较低处落下。' },
  { character: '腩', jyutping: 'naam5', tone: 5, category: '阳上', audioId: 'foundation.tone.naam5', description: '从较低处向上扬。' },
  { character: '面', jyutping: 'min6', tone: 6, category: '阳去', audioId: 'foundation.tone.min6', description: '在较低音高保持平稳。' },
  { character: '不', jyutping: 'bat1', tone: 1, category: '阴入', audioId: 'foundation.tone.bat1', description: '以 -t 收尾，短促。', entering: true },
  { character: '吃', jyutping: 'hek3', tone: 3, category: '中入', audioId: 'foundation.tone.hek3', description: '以 -k 收尾，短促。', entering: true },
  { character: '辣', jyutping: 'laat6', tone: 6, category: '阳入', audioId: 'foundation.tone.laat6', description: '以 -t 收尾，短促。', entering: true },
]

export const FOUNDATION_PHRASE_AUDIO_ID = 'foundation.phrase'
export const FOUNDATION_STEP_COUNT = 16
export const FOUNDATION_QUIZ_START = 13

export type FoundationProgress = {
  step: number
  answers: (boolean | null)[]
  startedAt: string | null
  completedAt: string | null
}

export function emptyFoundationProgress(): FoundationProgress {
  return { step: 0, answers: [null, null, null], startedAt: null, completedAt: null }
}

export function parseFoundationProgress(value: unknown): FoundationProgress {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return emptyFoundationProgress()
  const record = value as Record<string, unknown>
  let step = typeof record.step === 'number' && Number.isInteger(record.step)
    ? Math.max(0, Math.min(FOUNDATION_STEP_COUNT, record.step)) : 0
  const rawAnswers = record.answers
  const answers = Array.isArray(rawAnswers)
    ? [0, 1, 2].map((index) => typeof rawAnswers[index] === 'boolean' ? rawAnswers[index] as boolean : null)
    : [null, null, null]
  const firstMissingAnswer = answers.findIndex((answer) => answer === null)
  if (step > FOUNDATION_QUIZ_START && firstMissingAnswer >= 0) step = Math.min(step, FOUNDATION_QUIZ_START + firstMissingAnswer)
  const validDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value))
  const completedAt = step === FOUNDATION_STEP_COUNT && validDate(record.completedAt) ? record.completedAt : null
  if (step === FOUNDATION_STEP_COUNT && !completedAt) {
    step = FOUNDATION_STEP_COUNT - 1
    answers[2] = null
  }
  return {
    step,
    answers,
    startedAt: validDate(record.startedAt) ? record.startedAt : null,
    completedAt,
  }
}

export function nextFoundationProgress(current: FoundationProgress, answer?: boolean): FoundationProgress {
  if (current.completedAt) return current
  if (current.step >= FOUNDATION_QUIZ_START && answer === undefined) return current
  const now = new Date().toISOString()
  const answers = current.answers.slice()
  if (current.step >= FOUNDATION_QUIZ_START && current.step < FOUNDATION_STEP_COUNT && answer !== undefined) {
    answers[current.step - FOUNDATION_QUIZ_START] = answer
  }
  const step = Math.min(FOUNDATION_STEP_COUNT, current.step + 1)
  return { step, answers, startedAt: current.startedAt || now, completedAt: step === FOUNDATION_STEP_COUNT ? now : null }
}

export function foundationLessonResult(progress: FoundationProgress, courseId: string): LessonResultSnapshot | null {
  if (!progress.completedAt) return null
  const correctCount = progress.answers.filter((answer) => answer === true).length
  const startedAt = progress.startedAt ? Date.parse(progress.startedAt) : NaN
  const completedAt = Date.parse(progress.completedAt)
  return {
    courseId,
    lessonId: FOUNDATION_LESSON_ID,
    lessonTitle: '九声六调',
    answeredCount: 3,
    exerciseCount: 3,
    correctCount,
    wrongCount: 3 - correctCount,
    elapsedSeconds: Number.isFinite(startedAt) && Number.isFinite(completedAt) ? Math.max(0, Math.round((completedAt - startedAt) / 1000)) : 0,
    completedAt: progress.completedAt,
  }
}
