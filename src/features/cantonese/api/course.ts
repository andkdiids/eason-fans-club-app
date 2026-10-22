import { ApiError, apiClient } from '@/src/api/client'
import * as SecureStore from 'expo-secure-store'
import {
  parseCantoneseCourseResponse,
  parseCantoneseProgressResponse,
  type CantoneseCourseSnapshot,
  type CantoneseLesson,
  type CantoneseProgressAction,
  type CantoneseServerProgress,
} from '../server-course'

const COURSE_ENDPOINT = '/api/learning/cantonese/course'
const PROGRESS_ENDPOINT = '/api/learning/cantonese/progress'
const ANSWER_ENDPOINT = '/api/learning/cantonese/questions'
const REVIEW_ENDPOINT = '/api/learning/cantonese/review'
const PROGRESS_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

export type CantoneseAnswerFeedback = {
  questionId: string
  lessonId: string
  correct: boolean
  answer: string
  correctAnswer: string
  explanation: string | null
}

export type CantoneseReviewItem = {
  questionId: string
  lessonId: string
  type: string
  prompt: string
  options: { id: string; text: string }[]
  correctAnswer: string[]
  explanation: string
  knowledge: { text: string | null; jyutping: string | null; meaning: string | null; audioId: string | null }[]
  lastWrongAnswer: unknown
  attemptCount: number
  correctCount: number
  wrongCount: number
  consecutiveCorrect: number
  mastery: string
  lastWrongAt: string | null
  lastCorrectAt: string | null
  lastAnsweredAt: string | null
}

function progressCacheKey(userId: string) {
  const safeUserKey = encodeURIComponent(userId).replace(/[^A-Za-z0-9._-]/g, '_')
  return `cantonese-progress-v1-${safeUserKey}`
}

async function cacheProgress(userId: string, payload: unknown) {
  try {
    await SecureStore.setItemAsync(progressCacheKey(userId), JSON.stringify({ cachedAt: Date.now(), payload }))
  } catch {
    // Authoritative requests remain successful if the optional cache is unavailable.
  }
}

async function readCachedProgress(userId: string): Promise<CantoneseServerProgress | null> {
  try {
    const encoded = await SecureStore.getItemAsync(progressCacheKey(userId))
    if (!encoded) return null
    const value: unknown = JSON.parse(encoded)
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const cachedAt = (value as Record<string, unknown>).cachedAt
    if (typeof cachedAt !== 'number' || Date.now() - cachedAt > PROGRESS_CACHE_MAX_AGE_MS || cachedAt > Date.now()) return null
    const parsed = parseCantoneseProgressResponse((value as Record<string, unknown>).payload, 'CACHE')
    return parsed.contractValid ? parsed : null
  } catch {
    return null
  }
}

/** Reads the production, approved-only Cantonese course contract. */
export async function getCantoneseCourse(): Promise<CantoneseCourseSnapshot> {
  const payload = await apiClient.get<unknown>(COURSE_ENDPOINT, {
    authenticated: true,
    timeoutMs: 30_000,
  })
  return parseCantoneseCourseResponse(payload)
}

/** The server supports a lessonId query on the same course endpoint. */
export async function getCantoneseLesson(lessonId: string): Promise<CantoneseLesson | null> {
  const payload = await apiClient.get<unknown>(`${COURSE_ENDPOINT}?lessonId=${encodeURIComponent(lessonId)}`, {
    authenticated: true,
    timeoutMs: 30_000,
  })
  const snapshot = parseCantoneseCourseResponse(payload)
  return snapshot.lessons.find((lesson) => lesson.id === lessonId) ?? null
}

export async function getCantoneseLessonContent(lessonId: string) {
  return (await getCantoneseLesson(lessonId))?.content ?? []
}

export async function getCantoneseLessonQuestions(lessonId: string) {
  return (await getCantoneseLesson(lessonId))?.questions ?? []
}

/** Server is authoritative; SecureStore is only a bounded offline cache of a prior Server response. */
export async function getCantoneseProgress(userId: string): Promise<CantoneseServerProgress> {
  if (!userId.trim()) throw new ApiError(401, 'UNAUTHENTICATED', '登录后即可读取学习进度')
  try {
    const payload = await apiClient.get<unknown>(PROGRESS_ENDPOINT, { authenticated: true, timeoutMs: 30_000 })
    const progress = parseCantoneseProgressResponse(payload, 'SERVER')
    if (!progress.contractValid) throw new ApiError(502, 'INVALID_PROGRESS_RESPONSE', '学习进度暂时无法读取')
    await cacheProgress(userId, payload)
    return progress
  } catch (error) {
    if (!(error instanceof ApiError) || (error.status !== 0 && error.status < 500)) throw error
    const cached = await readCachedProgress(userId)
    if (cached) return cached
    throw error
  }
}

/** Every mutation is authenticated and the returned Server snapshot replaces the cache. */
export async function updateCantoneseLessonProgress(
  userId: string,
  lessonId: string,
  action: CantoneseProgressAction,
): Promise<CantoneseServerProgress> {
  const payload = await apiClient.post<unknown>(`${PROGRESS_ENDPOINT}/${encodeURIComponent(lessonId)}`, { action }, {
    authenticated: true,
    timeoutMs: 30_000,
  })
  const progress = parseCantoneseProgressResponse(payload, 'SERVER')
  if (!progress.contractValid) throw new ApiError(502, 'INVALID_PROGRESS_RESPONSE', '学习进度暂时无法更新')
  await cacheProgress(userId, payload)
  return progress
}

export async function submitCantoneseAnswer(
  questionId: string,
  selectedOptionIds: readonly string[],
  mode: 'LESSON' | 'REVIEW' = 'LESSON',
): Promise<CantoneseAnswerFeedback> {
  const payload = await apiClient.post<unknown>(`${ANSWER_ENDPOINT}/${encodeURIComponent(questionId)}/answer`, {
    selectedOptionIds: [...selectedOptionIds], mode,
  }, { authenticated: true, timeoutMs: 30_000 })
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiError(502, 'INVALID_ANSWER_RESPONSE', '答题结果暂时无法读取')
  }
  const value = payload as Record<string, unknown>
  if (value.code !== 'OK' || value.questionId !== questionId || typeof value.lessonId !== 'string' ||
    typeof value.correct !== 'boolean' || typeof value.answer !== 'string' || typeof value.correctAnswer !== 'string' ||
    !(value.explanation === null || typeof value.explanation === 'string')) {
    throw new ApiError(502, 'INVALID_ANSWER_RESPONSE', '答题结果暂时无法读取')
  }
  return {
    questionId, lessonId: value.lessonId, correct: value.correct,
    answer: value.answer, correctAnswer: value.correctAnswer, explanation: value.explanation,
  }
}

export async function getCantoneseReviewQueue(
  state: 'DUE' | 'MASTERED' | 'ALL' = 'DUE',
  limit = 8,
  questionId?: string,
  offset = 0,
): Promise<CantoneseReviewItem[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)))
  const safeOffset = Math.max(0, Math.min(100_000, Math.floor(offset)))
  const query = new URLSearchParams({ state, limit: String(safeLimit), offset: String(safeOffset) })
  if (questionId) query.set('questionId', questionId)
  const payload = await apiClient.get<unknown>(`${REVIEW_ENDPOINT}?${query.toString()}`, {
    authenticated: true, timeoutMs: 30_000,
  })
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiError(502, 'INVALID_REVIEW_RESPONSE', '复习内容暂时无法读取')
  }
  const value = payload as Record<string, unknown>
  if (value.code !== 'OK' || value.statusFilter !== 'APPROVED_ONLY' || !Array.isArray(value.items)) {
    throw new ApiError(502, 'INVALID_REVIEW_RESPONSE', '复习内容暂时无法读取')
  }
  return value.items.flatMap((item): CantoneseReviewItem[] => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return []
    const record = item as Record<string, unknown>
    if (typeof record.questionId !== 'string' || typeof record.lessonId !== 'string' || typeof record.prompt !== 'string' ||
      !Array.isArray(record.options) || !Array.isArray(record.correctAnswer) || !Array.isArray(record.knowledge)) return []
    const options = record.options.flatMap((option) => {
      if (!option || typeof option !== 'object' || Array.isArray(option)) return []
      const candidate = option as Record<string, unknown>
      return typeof candidate.id === 'string' && typeof candidate.text === 'string'
        ? [{ id: candidate.id, text: candidate.text }] : []
    })
    const knowledge = record.knowledge.flatMap((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return []
      const candidate = entry as Record<string, unknown>
      return [{
        text: typeof candidate.text === 'string' ? candidate.text : null,
        jyutping: typeof candidate.jyutping === 'string' ? candidate.jyutping : null,
        meaning: typeof candidate.meaning === 'string' ? candidate.meaning : null,
        audioId: typeof candidate.audioId === 'string' ? candidate.audioId : null,
      }]
    })
    if (options.length !== record.options.length || !record.correctAnswer.every((answer) => typeof answer === 'string')) return []
    return [{
      questionId: record.questionId, lessonId: record.lessonId,
      type: typeof record.type === 'string' ? record.type : 'UNKNOWN', prompt: record.prompt,
      options, correctAnswer: record.correctAnswer as string[],
      explanation: typeof record.explanation === 'string' ? record.explanation : '', knowledge,
      lastWrongAnswer: record.lastWrongAnswer ?? null,
      attemptCount: typeof record.attemptCount === 'number' ? record.attemptCount : 0,
      correctCount: typeof record.correctCount === 'number' ? record.correctCount : 0,
      wrongCount: typeof record.wrongCount === 'number' ? record.wrongCount : 0,
      consecutiveCorrect: typeof record.consecutiveCorrect === 'number' ? record.consecutiveCorrect : 0,
      mastery: typeof record.mastery === 'string' ? record.mastery : 'NEW',
      lastWrongAt: typeof record.lastWrongAt === 'string' ? record.lastWrongAt : null,
      lastCorrectAt: typeof record.lastCorrectAt === 'string' ? record.lastCorrectAt : null,
      lastAnsweredAt: typeof record.lastAnsweredAt === 'string' ? record.lastAnsweredAt : null,
    }]
  })
}

export type { CantoneseCourseSnapshot, CantoneseLesson }
