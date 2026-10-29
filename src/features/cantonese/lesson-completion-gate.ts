export type LessonCompletionOutcome = 'saved' | 'already-saved'

/** Coalesces rapid completion taps and keeps a successful save idempotent for this lesson screen. */
export class LessonCompletionGate {
  private saved = false
  private inFlight: Promise<LessonCompletionOutcome> | null = null

  run(save: () => Promise<unknown>): Promise<LessonCompletionOutcome> {
    if (this.saved) return Promise.resolve('already-saved')
    if (this.inFlight) return this.inFlight.then(() => 'already-saved')

    const operation = save().then(() => {
      this.saved = true
      return 'saved' as const
    }).finally(() => {
      this.inFlight = null
    })
    this.inFlight = operation
    return operation
  }

  isSaved() {
    return this.saved
  }
}
