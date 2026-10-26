export type AngelGiftRevealPhase =
  | 'IDLE'
  | 'GALAXY_ACCELERATE'
  | 'CORE_CHARGE'
  | 'BADGE_EMERGE'
  | 'BADGE_REVEAL'
  | 'RESULT'
  | 'DISMISSED'
  | 'ERROR'

export type AngelGiftRevealEvent =
  | 'START'
  | 'GALAXY_ACCELERATED'
  | 'CAN_REVEAL'
  | 'BADGE_EMERGED'
  | 'CARD_EXPANDED'
  | 'DISMISS'
  | 'FAILED'
  | 'RESET'

const TRANSITIONS: Readonly<Record<AngelGiftRevealPhase, Partial<Record<AngelGiftRevealEvent, AngelGiftRevealPhase>>>> = {
  IDLE: { START: 'GALAXY_ACCELERATE' },
  GALAXY_ACCELERATE: { GALAXY_ACCELERATED: 'CORE_CHARGE', FAILED: 'ERROR' },
  CORE_CHARGE: { CAN_REVEAL: 'BADGE_EMERGE', FAILED: 'ERROR' },
  BADGE_EMERGE: { BADGE_EMERGED: 'BADGE_REVEAL', FAILED: 'ERROR' },
  BADGE_REVEAL: { CARD_EXPANDED: 'RESULT', FAILED: 'ERROR' },
  RESULT: { DISMISS: 'DISMISSED' },
  DISMISSED: { RESET: 'IDLE', START: 'GALAXY_ACCELERATE' },
  ERROR: { RESET: 'IDLE', START: 'GALAXY_ACCELERATE' },
}

export function transitionAngelGiftReveal(phase: AngelGiftRevealPhase, event: AngelGiftRevealEvent): AngelGiftRevealPhase {
  return TRANSITIONS[phase][event] || phase
}

export function isAngelGiftDrawLocked(phase: AngelGiftRevealPhase) {
  return phase !== 'IDLE' && phase !== 'DISMISSED' && phase !== 'ERROR'
}

export function isAngelGiftRevealActive(phase: AngelGiftRevealPhase) {
  return phase === 'GALAXY_ACCELERATE' || phase === 'CORE_CHARGE' || phase === 'BADGE_EMERGE' || phase === 'BADGE_REVEAL' || phase === 'RESULT'
}

export function angelGiftRevealHeading(isNewBadge: boolean, isDuplicate: boolean) {
  if (isNewBadge) return '获得新勋章'
  if (isDuplicate) return '重复收藏'
  return '本次结果'
}
