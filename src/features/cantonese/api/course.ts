import { apiClient } from '@/src/api/client'
import {
  parseCantoneseCourseResponse,
  type CantoneseCourseSnapshot,
  type CantoneseLesson,
} from '../server-course'

const COURSE_ENDPOINT = '/api/learning/cantonese/course'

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

/**
 * Progress is intentionally not requested here: the production server at the
 * audited baseline has no Cantonese progress read/write route. SecureStore
 * legacy progress must not be promoted into authoritative course progress.
 */
export const cantoneseProgressApiSupport = 'SERVER_ROUTE_UNAVAILABLE' as const

export type { CantoneseCourseSnapshot, CantoneseLesson }
