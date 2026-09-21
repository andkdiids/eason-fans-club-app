export const listenModes = ['EASY', 'ADVANCED', 'HARD', 'EXPERT'] as const

export type ListenMode = typeof listenModes[number]
export type ListenSessionStatus = 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'ABANDONED' | 'EXPIRED' | 'CHEAT_DETECTED'

export type ListenQuestion = {
  publicId: string
  questionAttemptToken: string | null
  position: number
  playbackDurationSeconds: number
  maxPlayCount: number
  playCount: number
  remainingPlayCount: number
  answerMode: 'CHOICE' | 'INPUT'
  options: { key: string; label: string }[]
  answerDeadlineAt: string | null
  answerAvailableAt: string | null
}

export type ListenSession = {
  id: string
  mode: ListenMode
  modeLabel: string
  status: ListenSessionStatus
  score: number
  riskScore: number
  isValid: boolean
  clientSessionToken: string
  correctCount: number
  wrongCount: number
  currentStreak: number
  maxStreak: number
  livesRemaining: number
  maxWrongCount: number | null
  totalPlayCount: number
  currentPosition: number
  totalQuestions: number | null
  expiresAt: string
  pausedAt: string | null
  completedAt: string | null
  question: ListenQuestion | null
}

export type ListenLobbySession = {
  id: string
  mode: ListenMode
  currentPosition: number
  expiresAt: string
  score?: number
  currentStreak?: number
  wrongCount?: number
  livesRemaining?: number
  pausedAt?: string
}

export type ListenLobby = {
  expertEnabled: boolean
  weeklyBest: number | null
  monthlyBest: number | null
  recentSession: (ListenLobbySession & { completedAt?: string }) | null
  activeSessions: ListenLobbySession[]
  pausedSessions: ListenLobbySession[]
}

export type ListenPlayResult = {
  audioUrl: string
  durationSeconds: number
  playCount: number
  remainingPlayCount: number
  answerDeadlineAt: string | null
  answerAvailableAt: string | null
  expiresAt: string
  cheatDetected?: boolean
  exitAfterSeconds?: number
}

export type ListenAnswerResult = {
  duplicate: boolean
  correct: boolean
  answerStatus: 'CORRECT' | 'WRONG' | 'UNKNOWN'
  skipped: boolean
  correctSongTitle: string
  correctSongArtist: string | null
  correctSongAlbumTitle: string | null
  correctSongReleaseYear: number | null
  correctSongDescription: string | null
  awardedScore: number
  session: ListenSession
  ranks: { weekRank: number | null; monthRank: number | null } | null
  cheatDetected?: boolean
  exitAfterSeconds?: number
}

export type ForgetLyricsRange = 'today' | '7d' | 'all'
export type ForgetLyricsSort = 'recent' | 'most'

export type ForgetLyricsItem = {
  id: string
  title: string
  artist: string | null
  albumName: string | null
  coverUrl: string | null
  wrongCount: number
  rangeWrongCount: number
  todayWrongCount: number
  firstWrongAt: string
  lastWrongAt: string
}

export type ForgetLyricsData = {
  range: ForgetLyricsRange
  sort: ForgetLyricsSort
  todayDate: string
  total: number
  items: ForgetLyricsItem[]
}

export type ListenLeaderboardRow = {
  rank: number
  userId: string
  uid: number
  nickname: string
  avatarUrl: string | null
  score: number
  correctCount: number
  maxStreak: number
  totalPlayCount: number
  achievedAt: string
}

export type ListenLeaderboard = {
  rangeKey: string
  rangeDate: string | null
  rangeLabel: string
  mode: ListenMode
  rows: ListenLeaderboardRow[]
  currentUser: ListenLeaderboardRow | null
}

export type UnifiedLeaderboardRow = {
  rank: number
  user: { id: string; uid: number; nickname: string; avatarUrl: string | null }
  primaryValue: number
  primaryLabel: string
  secondary: { label: string; value: number | string }[]
  achievedAt: string
}

export type UnifiedLeaderboard = {
  status: 'ready' | 'empty' | 'unavailable'
  gameKey: string
  gameName: string
  route: string
  mode: string | null
  period: string | null
  periodLabel: string | null
  periodKey: string | null
  rangeKey: string | null
  rangeDate: string | null
  rangeLabel: string | null
  cacheKey: string | null
  rows: UnifiedLeaderboardRow[]
  unavailableReason?: string
}
