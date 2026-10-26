import type { Course, LearningExercise } from './domain'
import { isLocalCourseAudioAvailable } from './audio/catalog'

export type CourseValidationIssue = {
  path: string
  message: string
}

export function validateCourse(course: Course, hasAudio: (audioId: string) => boolean = isLocalCourseAudioAvailable): CourseValidationIssue[] {
  const issues: CourseValidationIssue[] = []
  const add = (path: string, message: string) => issues.push({ path, message })
  const itemIds = new Set<string>()
  const exerciseIds = new Set<string>()
  const lessonIds = new Set<string>()
  const unitIds = new Set<string>()

  if (!course.id.trim()) add('id', 'Course id is required.')
  if (!course.title.trim()) add('title', 'Course title is required.')
  if (!course.subtitle.trim()) add('subtitle', 'Course subtitle is required.')
  if (course.type !== 'LIFE_CANTONESE' && course.type !== 'SONG_CANTONESE') add('type', 'Unsupported course type.')
  if (!course.knowledgeItems.length) add('knowledgeItems', 'At least one knowledge item is required.')

  course.knowledgeItems.forEach((item, itemIndex) => {
    const path = 'knowledgeItems[' + itemIndex + ']'
    if (!item.id.trim()) add(path + '.id', 'Knowledge item id is required.')
    if (itemIds.has(item.id)) add(path + '.id', 'Knowledge item ids must be unique.')
    itemIds.add(item.id)
    if (!item.text.trim()) add(path + '.text', 'Traditional Chinese text is required.')
    if (!item.jyutping.trim()) add(path + '.jyutping', 'Jyutping must be explicit course data.')
    else if (!/^[a-z]+[1-6](?: [a-z]+[1-6])*$/.test(item.jyutping)) add(path + '.jyutping', 'Jyutping syllables need explicit tone numbers 1–6.')
    if (!item.meaning.trim()) add(path + '.meaning', 'Mandarin meaning is required.')
  })

  if (!course.units.length) add('units', 'At least one unit is required.')
  course.units.forEach((unit, unitIndex) => {
    const unitPath = 'units[' + unitIndex + ']'
    if (!unit.id.trim() || !unit.title.trim()) add(unitPath, 'Unit id and title are required.')
    if (unitIds.has(unit.id)) add(unitPath + '.id', 'Unit ids must be unique.')
    unitIds.add(unit.id)
    unit.lessons.forEach((lesson, lessonIndex) => {
      const lessonPath = unitPath + '.lessons[' + lessonIndex + ']'
      if (!lesson.id.trim()) add(lessonPath + '.id', 'Lesson id is required.')
      if (lessonIds.has(lesson.id)) add(lessonPath + '.id', 'Lesson ids must be unique.')
      lessonIds.add(lesson.id)
      if (!lesson.title.trim()) add(lessonPath + '.title', 'Lesson title is required.')
      if (lesson.estimatedMinutes < 1 || lesson.estimatedMinutes > 10) add(lessonPath + '.estimatedMinutes', 'Lessons should fit a short 1–10 minute session.')
      if (lesson.exercises.length < 6 || lesson.exercises.length > 10) add(lessonPath + '.exercises', 'A lesson must contain 6–10 exercises.')
      lesson.exercises.forEach((exercise, exerciseIndex) => {
        validateExercise(exercise, lessonPath + '.exercises[' + exerciseIndex + ']', itemIds, exerciseIds, add, hasAudio)
      })
    })
  })

  return issues
}

function validateExercise(
  exercise: LearningExercise,
  path: string,
  itemIds: Set<string>,
  exerciseIds: Set<string>,
  add: (path: string, message: string) => void,
  hasAudio: (audioId: string) => boolean,
) {
  if (!exercise.id.trim()) add(path + '.id', 'Exercise id is required.')
  if (exerciseIds.has(exercise.id)) add(path + '.id', 'Exercise ids must be unique.')
  exerciseIds.add(exercise.id)
  if (!exercise.prompt.trim()) add(path + '.prompt', 'Exercise prompt is required.')
  if (!exercise.knowledgeItemIds.length) add(path + '.knowledgeItemIds', 'Every exercise must link to a knowledge item.')
  exercise.knowledgeItemIds.forEach((id) => {
    if (!itemIds.has(id)) add(path + '.knowledgeItemIds', 'Unknown knowledge item: ' + id)
  })

  if (exercise.type === 'INTRO') {
    if (!itemIds.has(exercise.knowledgeItemId)) add(path + '.knowledgeItemId', 'Intro must reference a known knowledge item.')
  } else if (exercise.type === 'CHOICE' || exercise.type === 'LISTEN_CHOICE') {
    const choiceIds = exercise.choices.map((choice) => choice.id)
    if (choiceIds.length < 2) add(path + '.choices', 'Choice exercises need at least two choices.')
    if (new Set(choiceIds).size !== choiceIds.length) add(path + '.choices', 'Choice ids must be unique.')
    if (new Set(exercise.choices.map((choice) => choice.text.trim())).size !== exercise.choices.length) add(path + '.choices', 'Choice texts must be unique.')
    if (!choiceIds.includes(exercise.correctChoiceId)) add(path + '.correctChoiceId', 'The correct choice must be one of the choices.')
    if (exercise.type === 'LISTEN_CHOICE' && !hasAudio(exercise.audioId)) add(path + '.audioId', 'Listen choice needs a real playable course recording.')
  } else if (exercise.type === 'MATCH') {
    const ids = exercise.pairs.map((pair) => pair.id)
    if (exercise.pairs.length < 2) add(path + '.pairs', 'Match needs at least two pairs.')
    if (new Set(ids).size !== ids.length) add(path + '.pairs', 'Match pair ids must be unique.')
    if (new Set(exercise.pairs.map((pair) => pair.left.trim())).size !== exercise.pairs.length || new Set(exercise.pairs.map((pair) => pair.right.trim())).size !== exercise.pairs.length) add(path + '.pairs', 'Match labels must be unambiguous.')
  } else if (exercise.type === 'ORDER') {
    const tokenIds = exercise.tokens.map((token) => token.id)
    if (tokenIds.length < 2) add(path + '.tokens', 'Order needs at least two tokens.')
    if (new Set(tokenIds).size !== tokenIds.length) add(path + '.tokens', 'Order token ids must be unique.')
    if (exercise.answerTokenIds.length !== tokenIds.length || new Set(exercise.answerTokenIds).size !== tokenIds.length || exercise.answerTokenIds.some((id) => !tokenIds.includes(id))) {
      add(path + '.answerTokenIds', 'Answer must use every order token exactly once.')
    }
  } else if (exercise.type === 'TYPE') {
    if (!exercise.acceptedAnswers.length || !exercise.correctAnswer.trim()) add(path + '.acceptedAnswers', 'Type exercises need accepted answers and a correct answer.')
  } else if (exercise.type === 'SPEAK_PREP') {
    if (!exercise.modelText.trim() || !exercise.modelJyutping.trim()) add(path, 'Speak preparation needs explicit text and Jyutping.')
  }
}
