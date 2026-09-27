import { profileRouteForUid } from './user-identity'

type PublicProfileRoute = NonNullable<ReturnType<typeof profileRouteForUid>>

export function navigateToPostAuthorProfile(
  uid: number | null | undefined,
  push: (route: PublicProfileRoute) => void,
): boolean {
  const route = profileRouteForUid(uid)
  if (!route) return false
  push(route)
  return true
}
