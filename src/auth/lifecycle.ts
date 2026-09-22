import type { AuthStatus } from '@/src/auth/types'

/**
 * The root shell must treat restore as a separate state from being logged out.
 * `authReady` is deliberately supplied by AuthProvider instead of inferred
 * from a nullable user, because a restore can have no user for a short time.
 */
export function isAuthRestoring(status: AuthStatus) {
  return status === 'booting' || status === 'restoring'
}

export function canLoadAuthenticatedData(status: AuthStatus, authReady: boolean) {
  return authReady && status === 'authenticated'
}

export function shouldRedirectToLogin(status: AuthStatus) {
  return status === 'unauthenticated'
}
