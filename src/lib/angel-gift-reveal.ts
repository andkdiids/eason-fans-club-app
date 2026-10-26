export type AngelGiftRevealPhase =
  | 'IDLE'
  | 'REQUESTING'
  | 'POOL_ACTIVE'
  | 'RESULT_READY'
  | 'REVEALING'
  | 'REVEALED'
  | 'DISMISSED'
  | 'ERROR'

export type AngelGiftRevealEvent =
  | 'START'
  | 'POOL_STARTED'
  | 'RESULT_RECEIVED'
  | 'REVEAL_STARTED'
  | 'REVEAL_FINISHED'
  | 'DISMISS'
  | 'FAILED'
  | 'RESET'

const TRANSITIONS: Readonly<Record<AngelGiftRevealPhase, Partial<Record<AngelGiftRevealEvent, AngelGiftRevealPhase>>>> = {
  IDLE: { START: 'REQUESTING' },
  REQUESTING: { POOL_STARTED: 'POOL_ACTIVE', RESULT_RECEIVED: 'RESULT_READY', FAILED: 'ERROR' },
  POOL_ACTIVE: { RESULT_RECEIVED: 'RESULT_READY', FAILED: 'ERROR' },
  RESULT_READY: { REVEAL_STARTED: 'REVEALING', REVEAL_FINISHED: 'REVEALED', FAILED: 'ERROR' },
  REVEALING: { REVEAL_FINISHED: 'REVEALED', FAILED: 'ERROR' },
  REVEALED: { DISMISS: 'DISMISSED' },
  DISMISSED: { RESET: 'IDLE', START: 'REQUESTING' },
  ERROR: { RESET: 'IDLE', START: 'REQUESTING' },
}

export function transitionAngelGiftReveal(phase: AngelGiftRevealPhase, event: AngelGiftRevealEvent): AngelGiftRevealPhase {
  return TRANSITIONS[phase][event] || phase
}

export function isAngelGiftDrawLocked(phase: AngelGiftRevealPhase) {
  return phase !== 'IDLE' && phase !== 'DISMISSED' && phase !== 'ERROR'
}

export function angelGiftRevealHeading(isNewBadge: boolean, isDuplicate: boolean) {
  if (isNewBadge) return '获得新勋章'
  if (isDuplicate) return '重复收藏'
  return '本次结果'
}