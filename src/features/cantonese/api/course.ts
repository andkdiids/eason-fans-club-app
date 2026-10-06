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
const PROGRESS_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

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

export type { CantoneseCourseSnapshot, CantoneseLesson }
