import { advanceStreak } from './engine'
import type {
  AnswerRecord,
  LearningProgress,
  LessonLearningRecord,
  LessonResultSnapshot,
  LessonSessionSnapshot,
  MistakeRecord,
  SavedPhrase,
} from './domain'

export type LearningKeyValueDriver = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  deleteItem(key: string): Promise<void>
}

export type LearningProgressRepository = {
  getProgress(): Promise<LearningProgress>
  getSession(lessonId: string): Promise<LessonSessionSnapshot | null>
  saveSession(snapshot: LessonSessionSnapshot): Promise<void>
  clearSession(lessonId: string): Promise<void>
  recordAnswer(input: {
    lessonId: string
    exerciseId: string
    knowledgeItemIds: string[]
    correct: boolean
    answer: string
    answeredAt?: string
  }): Promise<AnswerRecord>
  completeLesson(lessonId: string, result: LessonResultSnapshot): Promise<LearningProgress>
  getMistakes(): Promise<MistakeRecord[]>
  savePhrase(knowledgeItemId: string): Promise<void>
  removePhrase(knowledgeItemId: string): Promise<void>
  getSavedItems(): Promise<SavedPhrase[]>
  resetLesson(lessonId: string, exerciseIds: readonly string[]): Promise<void>
  resetCourse(lessonIds: readonly string[], exerciseIds: readonly string[]): Promise<void>
}

type Manifest = { generation: string; count: number }

const CHUNK_TARGET_BYTES = 1700

function utf8Size(character: string) {
  const value = character.codePointAt(0) || 0
  if (value <= 0x7f) return 1
  if (value <= 0x7ff) return 2
  if (value <= 0xffff) return 3
  return 4
}

function splitUtf8(value: string, maxBytes = CHUNK_TARGET_BYTES) {
  const result: string[] = []
  let part = ''
  let size = 0
  for (const character of value) {
    const bytes = utf8Size(character)
    if (size + bytes > maxBytes && part) {
      result.push(part)
      part = ''
      size = 0
    }
    part += character
    size += bytes
  }
  if (part || result.length === 0) result.push(part)
  return result
}

export class ChunkedLearningStore {
  constructor(private readonly driver: LearningKeyValueDriver, private readonly prefix: string) {}

  private fullKey(key: string) {
    return this.prefix + '.' + key
  }

  private chunkKey(key: string, generation: string, index: number) {
    return this.fullKey(key) + '.chunk.' + generation + '.' + index
  }

  async read<T>(key: string, fallback: T): Promise<T> {
    const manifestKey = this.fullKey(key)
    const rawManifest = await this.driver.getItem(manifestKey)
    if (!rawManifest) return fallback

    try {
      const manifest = JSON.parse(rawManifest) as Manifest
      if (!manifest.generation || !Number.isInteger(manifest.count) || manifest.count < 1) return fallback
      const chunks: string[] = []
      for (let index = 0; index < manifest.count; index += 1) {
        const chunk = await this.driver.getItem(this.chunkKey(key, manifest.generation, index))
        if (chunk === null) return fallback
        chunks.push(chunk)
      }
      return JSON.parse(chunks.join('')) as T
    } catch {
      return fallback
    }
  }

  async write<T>(key: string, value: T): Promise<void> {
    const manifestKey = this.fullKey(key)
    const oldManifestValue = await this.driver.getItem(manifestKey)
    let oldManifest: Manifest | null = null
    try {
      oldManifest = oldManifestValue ? JSON.parse(oldManifestValue) as Manifest : null
    } catch {
      oldManifest = null
    }

    const generation = Date.now().toString(36) + Math.random().toString(36).slice(2, 9)
    const chunks = splitUtf8(JSON.stringify(value))
    try {
      for (let index = 0; index < chunks.length; index += 1) {
        await this.driver.setItem(this.chunkKey(key, generation, index), chunks[index])
      }
      await this.driver.setItem(manifestKey, JSON.stringify({ generation, count: chunks.length } satisfies Manifest))
    } catch (error) {
      for (let index = 0; index < chunks.length; index += 1) {
        await this.driver.deleteItem(this.chunkKey(key, generation, index)).catch(() => undefined)
      }
      throw error
    }

    if (oldManifest?.generation && Number.isInteger(oldManifest.count)) {
      for (let index = 0; index < oldManifest.count; index += 1) {
        await this.driver.deleteItem(this.chunkKey(key, oldManifest.generation, index)).catch(() => undefined)
      }
    }
  }

  async remove(key: string) {
    const manifestKey = this.fullKey(key)
    const rawManifest = await this.driver.getItem(manifestKey)
    if (rawManifest) {
      try {
        const manifest = JSON.parse(rawManifest) as Manifest
        if (manifest.generation && Number.isInteger(manifest.count)) {
          for (let index = 0; index < manifest.count; index += 1) {
            await this.driver.deleteItem(this.chunkKey(key, manifest.generation, index)).catch(() => undefined)
          }
        }
      } catch {
        // A damaged manifest should not prevent removing the record itself.
      }
    }
    await this.driver.deleteItem(manifestKey)
  }
}

const defaultProgress: LearningProgress = {
  completedLessonIds: [],
  lastLessonId: null,
  lastResult: null,
  streakDays: 0,
  lastCompletedDay: null,
  activityDay: null,
  activityLessonCount: 0,
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function nonnegativeNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

function safeResult(value: unknown): LessonResultSnapshot | null {
  const item = objectValue(value)
  if (!item || typeof item.courseId !== 'string' || typeof item.lessonId !== 'string' || typeof item.lessonTitle !== 'string' || typeof item.completedAt !== 'string') return null
  return {
    courseId: item.courseId,
    lessonId: item.lessonId,
    lessonTitle: item.lessonTitle,
    completedAt: item.completedAt,
    answeredCount: nonnegativeNumber(item.answeredCount),
    exerciseCount: nonnegativeNumber(item.exerciseCount),
    correctCount: nonnegativeNumber(item.correctCount),
    wrongCount: nonnegativeNumber(item.wrongCount),
    elapsedSeconds: nonnegativeNumber(item.elapsedSeconds),
  }
}

function safeProgress(value: unknown): LearningProgress {
  const item = objectValue(value)
  if (!item) return { ...defaultProgress, completedLessonIds: [] }
  const rawRecords = objectValue(item.lessonRecords)
  const lessonRecords: Record<string, LessonLearningRecord> = {}
  if (rawRecords) for (const [lessonId, value] of Object.entries(rawRecords)) {
    const record = objectValue(value)
    if (!record) continue
    lessonRecords[lessonId] = {
      firstCompletedAt: typeof record.firstCompletedAt === 'string' ? record.firstCompletedAt : null,
      bestScorePercent: typeof record.bestScorePercent === 'number' && Number.isFinite(record.bestScorePercent) ? Math.min(100, Math.max(0, record.bestScorePercent)) : null,
      lastStudiedAt: typeof record.lastStudiedAt === 'string' ? record.lastStudiedAt : null,
      lastReviewScorePercent: typeof record.lastReviewScorePercent === 'number' && Number.isFinite(record.lastReviewScorePercent) ? Math.min(100, Math.max(0, record.lastReviewScorePercent)) : null,
      reviewCount: Math.floor(nonnegativeNumber(record.reviewCount)),
      lastRecordedResultAt: typeof record.lastRecordedResultAt === 'string' ? record.lastRecordedResultAt : null,
    }
  }
  return {
    completedLessonIds: stringList(item.completedLessonIds),
    lastLessonId: typeof item.lastLessonId === 'string' ? item.lastLessonId : null,
    lastResult: safeResult(item.lastResult),
    streakDays: nonnegativeNumber(item.streakDays),
    lastCompletedDay: typeof item.lastCompletedDay === 'string' ? item.lastCompletedDay : null,
    activityDay: typeof item.activityDay === 'string' ? item.activityDay : null,
    activityLessonCount: nonnegativeNumber(item.activityLessonCount),
    ...(rawRecords ? { lessonRecords } : {}),
    ...(item.lastResultKind === 'FIRST' || item.lastResultKind === 'REVIEW' ? { lastResultKind: item.lastResultKind } : {}),
  }
}

function safeSession(value: unknown, lessonId: string): LessonSessionSnapshot | null {
  const item = objectValue(value)
  if (!item || item.lessonId !== lessonId || !Number.isInteger(item.currentExerciseIndex) || (item.currentExerciseIndex as number) < 0 || typeof item.startedAt !== 'string' || typeof item.updatedAt !== 'string' || !Array.isArray(item.answers)) return null
  const answers = item.answers.filter((answer): answer is AnswerRecord => {
    const record = objectValue(answer)
    return Boolean(record && typeof record.exerciseId === 'string' && typeof record.correct === 'boolean' && typeof record.answer === 'string' && typeof record.answeredAt === 'string')
  })
  if (answers.length !== item.answers.length || answers.length !== item.currentExerciseIndex) return null
  const selectedOptionsByQuestion = objectValue(item.selectedOptionsByQuestion)
  const safeSelections = selectedOptionsByQuestion ? Object.fromEntries(Object.entries(selectedOptionsByQuestion)
    .filter((entry): entry is [string, unknown[]] => Array.isArray(entry[1]))
    .map(([questionId, ids]) => [questionId, ids.filter((id): id is string => typeof id === 'string')])) : undefined
  const currentSequenceIndex = Number.isInteger(item.currentSequenceIndex) && (item.currentSequenceIndex as number) >= 0
    ? item.currentSequenceIndex as number : undefined
  return {
    lessonId, currentExerciseIndex: item.currentExerciseIndex as number, answers,
    ...(currentSequenceIndex === undefined ? {} : { currentSequenceIndex }),
    ...(safeSelections === undefined ? {} : { selectedOptionsByQuestion: safeSelections }),
    ...(item.wrongExerciseIds === undefined ? {} : { wrongExerciseIds: stringList(item.wrongExerciseIds) }),
    ...(item.mode === 'FIRST' || item.mode === 'REVIEW' ? { mode: item.mode } : {}),
    startedAt: item.startedAt, updatedAt: item.updatedAt,
  }
}

function resultScorePercent(result: LessonResultSnapshot) {
  return result.answeredCount > 0 ? Math.round(result.correctCount * 100 / result.answeredCount) : 0
}

function safeMistakes(value: unknown): MistakeRecord[] {
  if (!Array.isArray(value)) return []
  return value.filter((record): record is MistakeRecord => {
    const item = objectValue(record)
    return Boolean(item && typeof item.exerciseId === 'string' && typeof item.lessonId === 'string' && Array.isArray(item.knowledgeItemIds) && item.knowledgeItemIds.every((id: unknown) => typeof id === 'string') && typeof item.wrongCount === 'number' && typeof item.lastWrongAt === 'string' && (item.lastCorrectAt === null || typeof item.lastCorrectAt === 'string') && ['NEW', 'LEARNING', 'MASTERED'].includes(String(item.mastery)) && typeof item.consecutiveCorrect === 'number' && typeof item.lastWrongAnswer === 'string')
  })
}

function safeSaved(value: unknown): SavedPhrase[] {
  if (!Array.isArray(value)) return []
  return value.filter((record): record is SavedPhrase => {
    const item = objectValue(record)
    return Boolean(item && typeof item.knowledgeItemId === 'string' && typeof item.savedAt === 'string')
  })
}

export function createLearningProgressRepository(userId: string, driver: LearningKeyValueDriver): LearningProgressRepository {
  const storage = new ChunkedLearningStore(driver, 'ecfc.learning.v1.' + encodeURIComponent(userId))
  const readProgress = async () => safeProgress(await storage.read<unknown>('progress', null))
  const readMistakes = async () => safeMistakes(await storage.read<unknown>('mistakes', null))
  const readSaved = async () => safeSaved(await storage.read<unknown>('saved', null))

  return {
    getProgress: readProgress,

    getSession: async (lessonId) => safeSession(await storage.read<unknown>('session.' + encodeURIComponent(lessonId), null), lessonId),

    async saveSession(snapshot) {
      await storage.write('session.' + encodeURIComponent(snapshot.lessonId), snapshot)
    },

    clearSession: (lessonId) => storage.remove('session.' + encodeURIComponent(lessonId)),

    async recordAnswer(input) {
      const answeredAt = input.answeredAt || new Date().toISOString()
      const answer: AnswerRecord = {
        exerciseId: input.exerciseId,
        correct: input.correct,
        answer: input.answer,
        answeredAt,
      }
      const mistakes = await readMistakes()
      const existing = mistakes.find((record) => record.exerciseId === input.exerciseId)

      if (!input.correct) {
        const next: MistakeRecord = {
          exerciseId: input.exerciseId,
          lessonId: input.lessonId,
          knowledgeItemIds: input.knowledgeItemIds.slice(),
          wrongCount: (existing?.wrongCount || 0) + 1,
          lastWrongAt: answeredAt,
          lastCorrectAt: existing?.lastCorrectAt || null,
          mastery: 'LEARNING',
          consecutiveCorrect: 0,
          lastWrongAnswer: input.answer,
        }
        const nextMistakes = existing ? mistakes.map((record) => record.exerciseId === input.exerciseId ? next : record) : [...mistakes, next]
        await storage.write('mistakes', nextMistakes)
      } else if (existing) {
        const consecutiveCorrect = existing.consecutiveCorrect + 1
        const next: MistakeRecord = {
          ...existing,
          lastCorrectAt: answeredAt,
          consecutiveCorrect,
          mastery: consecutiveCorrect >= 2 ? 'MASTERED' : 'LEARNING',
        }
        await storage.write('mistakes', mistakes.map((record) => record.exerciseId === input.exerciseId ? next : record))
      }

      return answer
    },

    async completeLesson(lessonId, result) {
      const progress = await readProgress()
      if (progress.lessonRecords?.[lessonId]?.lastRecordedResultAt === result.completedAt || (progress.lastResult?.lessonId === lessonId && progress.lastResult.completedAt === result.completedAt)) {
        await storage.remove('session.' + encodeURIComponent(lessonId))
        return progress
      }
      const firstCompletion = !progress.completedLessonIds.includes(lessonId)
      const score = resultScorePercent(result)
      const previousRecord = progress.lessonRecords?.[lessonId]
      const record: LessonLearningRecord = {
        firstCompletedAt: firstCompletion ? result.completedAt : previousRecord?.firstCompletedAt ?? null,
        bestScorePercent: Math.max(score, previousRecord?.bestScorePercent ?? 0),
        lastStudiedAt: result.completedAt,
        lastReviewScorePercent: firstCompletion ? previousRecord?.lastReviewScorePercent ?? null : score,
        reviewCount: (previousRecord?.reviewCount ?? 0) + (firstCompletion ? 0 : 1),
        lastRecordedResultAt: result.completedAt,
      }
      const completedLessonIds = progress.completedLessonIds.includes(lessonId)
        ? progress.completedLessonIds
        : [...progress.completedLessonIds, lessonId]
      const streak = firstCompletion
        ? advanceStreak(progress.streakDays, progress.lastCompletedDay, result.completedAt)
        : { streakDays: progress.streakDays, lastCompletedDay: progress.lastCompletedDay }
      const nextProgress: LearningProgress = {
        ...progress,
        completedLessonIds,
        lastLessonId: lessonId,
        lastResult: result,
        lastResultKind: firstCompletion ? 'FIRST' : 'REVIEW',
        lessonRecords: { ...progress.lessonRecords, [lessonId]: record },
        streakDays: streak.streakDays,
        lastCompletedDay: streak.lastCompletedDay,
        activityDay: firstCompletion ? streak.lastCompletedDay : progress.activityDay,
        activityLessonCount: firstCompletion ? (progress.activityDay === streak.lastCompletedDay ? progress.activityLessonCount + 1 : 1) : progress.activityLessonCount,
      }
      await storage.write('progress', nextProgress)
      await storage.remove('session.' + encodeURIComponent(lessonId))
      return nextProgress
    },

    getMistakes: readMistakes,

    async savePhrase(knowledgeItemId) {
      const items = await readSaved()
      if (items.some((item) => item.knowledgeItemId === knowledgeItemId)) return
      await storage.write('saved', [...items, { knowledgeItemId, savedAt: new Date().toISOString() }])
    },

    async removePhrase(knowledgeItemId) {
      const items = await readSaved()
      await storage.write('saved', items.filter((item) => item.knowledgeItemId !== knowledgeItemId))
    },

    getSavedItems: readSaved,

    async resetLesson(lessonId, exerciseIds) {
      const progress = await readProgress()
      await storage.write('progress', {
        ...progress,
        completedLessonIds: progress.completedLessonIds.filter((id) => id !== lessonId),
        lastLessonId: progress.lastLessonId === lessonId ? null : progress.lastLessonId,
        lastResult: progress.lastResult?.lessonId === lessonId ? null : progress.lastResult,
      })
      await storage.remove('session.' + encodeURIComponent(lessonId))
      const mistakes = await readMistakes()
      await storage.write('mistakes', mistakes.filter((record) => !exerciseIds.includes(record.exerciseId)))
    },

    async resetCourse(lessonIds, exerciseIds) {
      await storage.write('progress', defaultProgress)
      for (const lessonId of lessonIds) await storage.remove('session.' + encodeURIComponent(lessonId))
      const mistakes = await readMistakes()
      await storage.write('mistakes', mistakes.filter((record) => !exerciseIds.includes(record.exerciseId)))
    },
  }
}
