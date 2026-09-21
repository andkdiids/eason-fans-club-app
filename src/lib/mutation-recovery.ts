import { ApiError } from '@/src/api/client'

export function isMutationRecoveryCandidate(error: unknown) {
  return error instanceof ApiError && (error.status === 0 || error.status >= 500 || error.status === 409)
}

export function checkinMutationCompleted(status: { checkedToday: boolean }) {
  return status.checkedToday
}

export function prescriptionMutationCompleted(status: { hasDrawn: boolean }) {
  return status.hasDrawn
}
