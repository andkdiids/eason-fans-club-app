export type UserSummary = {
  id: string
  uid: number
  nickname: string
  avatarUrl: string | null
}

export type UserProfile = UserSummary & {
  displayName?: string | null
  bio?: string | null
  level?: number | null
  experience?: number | null
}
