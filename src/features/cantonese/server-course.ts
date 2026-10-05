export type CourseAccess = 'NOT_RELEASED' | 'LOCKED' | 'AVAILABLE' | 'COMPLETED'
export type CourseReadiness = 'READY' | 'CONTENT_NOT_READY' | 'UNKNOWN'
export type ServerQuestionType = 'SINGLE_SELECT' | 'MULTI_SELECT' | 'TRUE_FALSE' | 'LISTENING' | 'SPEAKING' | 'UNKNOWN'

export type CantoneseLessonDefinition = {
  id: string
  lessonNumber: number
  title: string
  subtitle: string | null
  description: string | null
  sortOrder: number
  prerequisiteLessonId: string | null
}

export type CantoneseLessonContent = {
  id: string
  lessonId: string
  stageId: string
  stepId: string
  section: string | null
  sortOrder: number
  title: string | null
  body: string | null
  contentType: string | null
  displayText: string | null
  jyutping: string | null
  translation: string | null
  explanation: string | null
  usageNote: string | null
  audioId: string | null
  requiresAudio: boolean
  requiresSpeaking: boolean
}

export type CantoneseLessonQuestion = {
  id: string
  lessonId: string
  stageId: string
  type: ServerQuestionType
  prompt: string
  options: unknown
  explanation: string | null
  prerequisiteContentIds: string[]
  audioId: string | null
  speakingReferenceId: string | null
  sortOrder: number
}

export type CantoneseReadyAudio = {
  id: string
  status: 'READY'
  audioKey: string | null
  audioVersion: number | null
  checksum: string | null
  fileSize: number | null
}

export type CantoneseLesson = CantoneseLessonDefinition & {
  readiness: CourseReadiness
  content: CantoneseLessonContent[]
  questions: CantoneseLessonQuestion[]
  audio: CantoneseReadyAudio[]
}

export type CantoneseCourseSnapshot = {
  approvedOnly: boolean
  code: string | null
  lessons: CantoneseLesson[]
}

export type CantoneseServerProgress = {
  completedLessonIds: readonly string[]
} | null

type RecordValue = Record<string, unknown>

function isRecord(value: unknown): value is RecordValue {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function finiteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function bool(value: unknown): boolean {
  return value === true
}

function stringList(value: unknown): string[] {
  return list(value).filter((item): item is string => typeof item === 'string')
}

function questionType(value: unknown): ServerQuestionType {
  switch (value) {
    case 'SINGLE_SELECT':
    case 'MULTI_SELECT':
    case 'TRUE_FALSE':
    case 'LISTENING':
    case 'SPEAKING':
      return value
    default:
      return 'UNKNOWN'
  }
}

function readinessMap(payload: RecordValue): Map<string, CourseReadiness> {
  const result = new Map<string, CourseReadiness>()
  for (const value of list(payload.courseReadiness)) {
    if (!isRecord(value)) continue
    const id = text(value.lessonId)
    if (!id) continue
    result.set(id, value.status === 'READY' ? 'READY' : value.status === 'CONTENT_NOT_READY' ? 'CONTENT_NOT_READY' : 'UNKNOWN')
  }
  return result
}

function parseDefinition(value: unknown): CantoneseLessonDefinition | null {
  if (!isRecord(value)) return null
  const id = text(value.lessonId)
  const title = text(value.title)
  if (!id || !title) return null
  return {
    id,
    lessonNumber: finiteNumber(value.lessonNumber),
    title,
    subtitle: text(value.subtitle),
    description: text(value.description),
    sortOrder: finiteNumber(value.sortOrder),
    prerequisiteLessonId: text(value.prerequisiteLessonId),
  }
}

function parseContent(value: unknown): CantoneseLessonContent | null {
  if (!isRecord(value)) return null
  const id = text(value.externalId)
  const lessonId = text(value.lessonId)
  if (!id || !lessonId) return null
  return {
    id,
    lessonId,
    stageId: text(value.stageId) ?? '',
    stepId: text(value.stepId) ?? '',
    section: text(value.section),
    sortOrder: finiteNumber(value.sortOrder),
    title: text(value.title),
    body: text(value.body),
    contentType: text(value.contentType),
    displayText: text(value.displayText),
    jyutping: text(value.jyutping),
    translation: text(value.translation),
    explanation: text(value.explanation),
    usageNote: text(value.usageNote),
    audioId: text(value.audioId),
    requiresAudio: bool(value.requiresAudio),
    requiresSpeaking: bool(value.requiresSpeaking),
  }
}

function parseQuestion(value: unknown): CantoneseLessonQuestion | null {
  if (!isRecord(value)) return null
  const id = text(value.externalId)
  const lessonId = text(value.lessonId)
  const prompt = text(value.prompt)
  if (!id || !lessonId || !prompt) return null
  return {
    id,
    lessonId,
    stageId: text(value.stageId) ?? '',
    type: questionType(value.questionType),
    prompt,
    options: value.options ?? null,
    explanation: text(value.explanation),
    prerequisiteContentIds: stringList(value.prerequisiteContentIds),
    audioId: text(value.audioId),
    speakingReferenceId: text(value.speakingReferenceId),
    sortOrder: finiteNumber(value.sortOrder),
  }
}

function parseAudio(value: unknown): CantoneseReadyAudio | null {
  if (!isRecord(value)) return null
  const id = text(value.externalId)
  if (!id) return null
  return {
    id,
    // The production course route returns APPROVED + READY assets only.
    status: 'READY',
    audioKey: text(value.audioKey),
    audioVersion: typeof value.audioVersion === 'number' && Number.isFinite(value.audioVersion) ? value.audioVersion : null,
    checksum: text(value.checksum),
    fileSize: typeof value.fileSize === 'number' && Number.isFinite(value.fileSize) ? value.fileSize : null,
  }
}

/** Parses only the production course response; local packs are never merged. */
export function parseCantoneseCourseResponse(payload: unknown): CantoneseCourseSnapshot {
  if (!isRecord(payload)) return { approvedOnly: false, code: null, lessons: [] }

  const definitions = list(payload.courses).map(parseDefinition).filter((item): item is CantoneseLessonDefinition => item !== null)
  const contents = list(payload.lessonContents).map(parseContent).filter((item): item is CantoneseLessonContent => item !== null)
  const questions = list(payload.questions).map(parseQuestion).filter((item): item is CantoneseLessonQuestion => item !== null)
  const audio = list(payload.audioAssets).map(parseAudio).filter((item): item is CantoneseReadyAudio => item !== null)
  const readiness = readinessMap(payload)

  const lessons = definitions
    .map((definition) => ({
      ...definition,
      readiness: readiness.get(definition.id) ?? 'UNKNOWN' as const,
      content: contents.filter((item) => item.lessonId === definition.id).sort((a, b) => a.sortOrder - b.sortOrder),
      questions: questions.filter((item) => item.lessonId === definition.id).sort((a, b) => a.sortOrder - b.sortOrder),
      audio: audio.filter((item) => itemIsUsedByLesson(item.id, definition.id, contents, questions)),
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.lessonNumber - b.lessonNumber)

  return {
    approvedOnly: payload.statusFilter === 'APPROVED_ONLY',
    code: text(payload.code),
    lessons,
  }
}

function itemIsUsedByLesson(
  audioId: string,
  lessonId: string,
  content: CantoneseLessonContent[],
  questions: CantoneseLessonQuestion[],
) {
  return content.some((item) => item.lessonId === lessonId && item.audioId === audioId)
    || questions.some((item) => item.lessonId === lessonId && item.audioId === audioId)
}

/** Fail closed when release/progress fields are absent; never infer from lesson order. */
export function resolveCantoneseLessonAccess(
  lessons: readonly CantoneseLesson[],
  progress: CantoneseServerProgress,
): Record<string, CourseAccess> {
  const completed = progress ? new Set(progress.completedLessonIds) : null
  return Object.fromEntries(lessons.map((lesson) => {
    if (lesson.readiness !== 'READY') return [lesson.id, 'NOT_RELEASED' as const]
    if (completed?.has(lesson.id)) return [lesson.id, 'COMPLETED' as const]
    if (lesson.prerequisiteLessonId !== null && (!completed || !completed.has(lesson.prerequisiteLessonId))) {
      return [lesson.id, 'LOCKED' as const]
    }
    return [lesson.id, 'AVAILABLE' as const]
  }))
}

export function isPlayableServerAudio(audioId: string | null | undefined, audio: readonly CantoneseReadyAudio[]): boolean {
  return Boolean(audioId && audio.some((item) => item.id === audioId && item.status === 'READY' && item.checksum && item.fileSize && item.fileSize > 0))
}

export function getQuestionOptions(options: unknown): { id: string; label: string }[] {
  const values = Array.isArray(options)
    ? options
    : isRecord(options) && Array.isArray(options.choices)
      ? options.choices
      : isRecord(options) && Array.isArray(options.options)
        ? options.options
        : []

  return values.flatMap((value, index) => {
    if (typeof value === 'string' && value.trim()) return [{ id: String(index), label: value.trim() }]
    if (!isRecord(value)) return []
    const id = text(value.id) ?? text(value.key) ?? String(index)
    const label = text(value.text) ?? text(value.label)
    return label ? [{ id, label }] : []
  })
}
