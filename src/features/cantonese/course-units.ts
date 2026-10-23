import type { CantoneseLesson } from './server-course'

export type CantoneseLessonUnit = Readonly<{
  id: string
  title: string
  lessons: readonly CantoneseLesson[]
}>

const UNIT_RANGES = [
  { id: 'unit-01-first-cantonese', title: '第一次讲粤语', min: 1, max: 4 },
  { id: 'unit-02-greetings', title: '日常见面', min: 5, max: 5 },
  { id: 'unit-03-outings', title: '出街', min: 6, max: 6 },
  { id: 'unit-04-dining', title: '食饭啦', min: 7, max: 7 },
] as const

/** Presentation-only grouping. Lesson content, ordering, and progress stay server/local-source owned. */
export function groupCantoneseLessonsByUnit(lessons: readonly CantoneseLesson[]): CantoneseLessonUnit[] {
  const sorted = [...lessons].sort((a, b) => a.lessonNumber - b.lessonNumber)
  const groups: CantoneseLessonUnit[] = UNIT_RANGES
    .map((unit) => ({ ...unit, lessons: sorted.filter((lesson) => lesson.lessonNumber >= unit.min && lesson.lessonNumber <= unit.max) }))
    .filter((unit) => unit.lessons.length > 0)

  const groupedIds = new Set(groups.flatMap((unit) => unit.lessons.map((lesson) => lesson.id)))
  const ungrouped = sorted.filter((lesson) => !groupedIds.has(lesson.id))
  if (ungrouped.length) groups.push({ id: 'unit-more-lessons', title: '后续课程', lessons: ungrouped })
  return groups
}
