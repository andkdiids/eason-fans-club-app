import type { UserSummary } from '@/src/types/user'

export type AuthStatus = 'booting' | 'restoring' | 'authenticated' | 'unauthenticated' | 'network-error'

export type LoginInput = {
  identifierType: 'phone' | 'email'
  identifier: string
  password: string
  phoneCountry?: string
}

export type AuthContextValue = {
  status: AuthStatus
  authReady: boolean
  user: UserSummary | null
  errorMessage: string | null
  signIn: (input: LoginInput) => Promise<void>
  signOut: () => Promise<void>
  retryRestore: () => Promise<void>
}
