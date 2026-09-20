import type { UserSummary } from '@/src/types/user'

export type AuthStatus = 'booting' | 'authenticated' | 'unauthenticated' | 'network-error'

export type LoginInput = {
  identifierType: 'phone' | 'email'
  identifier: string
  password: string
  phoneCountry?: string
}

export type AuthContextValue = {
  status: AuthStatus
  user: UserSummary | null
  errorMessage: string | null
  signIn: (input: LoginInput) => Promise<void>
  signOut: () => Promise<void>
  retryRestore: () => Promise<void>
}
