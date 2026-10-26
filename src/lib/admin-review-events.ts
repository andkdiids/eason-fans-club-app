import type { ReviewDecision, ReviewSourceType } from '@/src/lib/admin-review'

type DecisionEvent = { sourceId: string; sourceType: ReviewSourceType; decision: ReviewDecision }
const listeners = new Set<(event: DecisionEvent) => void>()

export function subscribeAdminReviewDecision(listener: (event: DecisionEvent) => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function publishAdminReviewDecision(event: DecisionEvent) {
  for (const listener of listeners) listener(event)
}
