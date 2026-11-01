/** Creates a guard scoped to the current JavaScript app session. */
export function createAutoUpdateSessionGuard() {
  let started = false
  return () => {
    if (started) return false
    started = true
    return true
  }
}
