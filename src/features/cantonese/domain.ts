export type CourseType = 'LIFE_CANTONESE' | 'SONG_CANTONESE'
export type KnowledgeItemType = 'WORD' | 'PHRASE' | 'GRAMMAR' | 'LISTENING'
export type ExerciseType = 'INTRO' | 'CHOICE' | 'LISTEN_CHOICE' | 'MATCH' | 'ORDER' | 'TYPE' | 'SPEAK_PREP'

export type KnowledgeItem = {
  id: string
  type: KnowledgeItemType
  text: string
  jyutping: string
  meaning: string
  audioId?: string
}

export type ExerciseBase = {
  id: string
  type: ExerciseType
  prompt: string
  knowledgeItemIds: string[]
  explanation?: string
}

export type IntroExercise = ExerciseBase & {
  type: 'INTRO'
  knowledgeItemId: string
}

export type ChoiceOption = {
  id: string
  text: string
}

export type ChoiceExercise = ExerciseBase & {
  type: 'CHOICE'
  choices: ChoiceOption[]
  correctChoiceId: string
}

export type ListenChoiceExercise = ExerciseBase & {
  type: 'LISTEN_CHOICE'
  audioId: string
  choices: ChoiceOption[]
  correctChoiceId: string
}

export type MatchPair = {
  id: string
  left: string
  right: string
}

export type MatchExercise = ExerciseBase & {
  type: 'MATCH'
  pairs: MatchPair[]
}

export type OrderToken = {
  id: string
  text: string
}

export type OrderExercise = ExerciseBase & {
  type: 'ORDER'
  tokens: OrderToken[]
  answerTokenIds: string[]
}

export type TypeExercise = ExerciseBase & {
  type: 'TYPE'
  acceptedAnswers: string[]
  correctAnswer: string
}

export type SpeakPrepExercise = ExerciseBase & {
  type: 'SPEAK_PREP'
  modelText: string
  modelJyutping: string
}

export type LearningExercise =
  | IntroExercise
  | ChoiceExercise
  | ListenChoiceExercise
  | MatchExercise
  | OrderExercise
  | TypeExercise
  | SpeakPrepExercise

export type Lesson = {
  id: string
  title: string
  order: number
  estimatedMinutes: number
  exercises: LearningExercise[]
}

export type CourseUnit = {
  id: string
  title: string
  order: number
  lessons: Lesson[]
}

export type Course = {
  id: string
  title: string
  subtitle: string
  type: CourseType
  contentStatus: 'CONTENT_REVIEW_REQUIRED' | 'REVIEWED'
  knowledgeItems: KnowledgeItem[]
  units: CourseUnit[]
}

export type AnswerRecord = {
  exerciseId: string
  correct: boolean
  answer: string
  answeredAt: string
}

export type LessonSessionSnapshot = {
  lessonId: string
  mode?: 'FIRST' | 'REVIEW'
  currentExerciseIndex: number
  currentSequenceIndex?: number
  selectedOptionsByQuestion?: Record<string, string[]>
  answers: AnswerRecord[]
  wrongExerciseIds?: string[]
  startedAt: string
  updatedAt: string
}

export type LessonResultSnapshot = {
  courseId: string
  lessonId: string
  lessonTitle: string
  answeredCount: number
  exerciseCount: number
  correctCount: number
  wrongCount: number
  elapsedSeconds: number
  completedAt: string
}

export type LearningProgress = {
  completedLessonIds: string[]
  lastLessonId: string | null
  lastResult: LessonResultSnapshot | null
  streakDays: number
  lastCompletedDay: string | null
  activityDay: string | null
  activityLessonCount: number
  lessonRecords?: Record<string, LessonLearningRecord>
  lastResultKind?: 'FIRST' | 'REVIEW'
}

export type LessonLearningRecord = {
  firstCompletedAt: string | null
  bestScorePercent: number | null
  lastStudiedAt: string | null
  lastReviewScorePercent: number | null
  reviewCount: number
  lastRecordedResultAt: string | null
}

export type MistakeMastery = 'NEW' | 'LEARNING' | 'MASTERED'

export type MistakeRecord = {
  exerciseId: string
  lessonId: string
  knowledgeItemIds: string[]
  wrongCount: number
  lastWrongAt: string
  lastCorrectAt: string | null
  mastery: MistakeMastery
  consecutiveCorrect: number
  lastWrongAnswer: string
}

export type SavedPhrase = {
  knowledgeItemId: string
  savedAt: string
}
