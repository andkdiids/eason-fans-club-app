import { ApiError } from '@/src/api/client'

/** Serializes the two rewards from a home session without dropping either tap.
 * The validity predicate prevents a queued action from running in another account. */
export function createHomeDailyQueue() {
  let tail: Promise<unknown> = Promise.resolve()
  return {
    run<T>(work: () => Promise<T>, current: () => boolean): Promise<T> {
      const next = tail.then(() => {
        if (!current()) throw new ApiError(0, 'STALE_AUTH_SESSION', '账号已切换')
        return work()
      })
      tail = next.catch(() => undefined)
      return next
    },
  }
}
/** Admission-busy is a server-certified pre-transaction rejection, unlike a timeout.
 * Give it one bounded delayed retry; all other failures go to normal status recovery. */
export async function runHomeDailyMutation<T>(work: () => Promise<T>, current: () => boolean, wait = () => new Promise<void>(resolve => setTimeout(resolve, 2100))): Promise<T> {
  try {
    return await work()
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 503 || error.code !== 'DAILY_MUTATION_BUSY' || !current()) throw error
    await wait()
    if (!current()) throw new ApiError(0, 'STALE_AUTH_SESSION', '账号已切换')
    return work()
  }
}