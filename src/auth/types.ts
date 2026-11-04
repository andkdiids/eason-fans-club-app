import type { UserSummary } from '@/src/types/user'
import type { SavedAccount } from '@/src/auth/account-storage'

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
  savedAccounts: SavedAccount[]
  activeAccountId: string | null
  isAddingAccount: boolean
  reloginAccountId: string | null
  sessionGeneration: number
  errorMessage: string | null
  signIn: (input: LoginInput) => Promise<void>
  addAccount: (input: LoginInput) => Promise<void>
  beginAddAccount: () => void
  beginReloginAccount: (userId: string) => void
  cancelAddAccount: () => void
  switchAccount: (userId: string) => Promise<void>
  removeAccount: (userId: string) => Promise<void>
  signOut: () => Promise<'authenticated' | 'unauthenticated' | 'network-error'>
  retryRestore: () => Promise<void>
}
