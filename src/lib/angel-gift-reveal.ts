export type AngelGiftRevealPhase =
  | 'IDLE'
  | 'DRAW_REQUEST'
  | 'GALAXY_CHARGE'
  | 'METEOR_APPROACH'
  | 'IMPACT_FLASH'
  | 'BADGE_REVEAL'
  | 'BADGE_FLOAT'
  | 'RESULT_ACTIONS'
  | 'ERROR'

export type AngelGiftRevealEvent =
  | 'START'
  | 'REQUEST_STARTED'
  | 'READY'
  | 'IMPACT'
  | 'FLASH_COMPLETE'
  | 'BADGE_REVEALED'
  | 'FLOAT_COMPLETE'
  | 'RESET'
  | 'FAILED'

const TRANSITIONS: Readonly<Record<AngelGiftRevealPhase, Partial<Record<AngelGiftRevealEvent, AngelGiftRevealPhase>>>> = {
  IDLE: { START: 'DRAW_REQUEST' },
  DRAW_REQUEST: { REQUEST_STARTED: 'GALAXY_CHARGE', FAILED: 'ERROR' },
  GALAXY_CHARGE: { READY: 'METEOR_APPROACH', FAILED: 'ERROR' },
  METEOR_APPROACH: { IMPACT: 'IMPACT_FLASH', FAILED: 'ERROR' },
  IMPACT_FLASH: { FLASH_COMPLETE: 'BADGE_REVEAL', FAILED: 'ERROR' },
  BADGE_REVEAL: { BADGE_REVEALED: 'BADGE_FLOAT', FAILED: 'ERROR' },
  BADGE_FLOAT: { FLOAT_COMPLETE: 'RESULT_ACTIONS', FAILED: 'ERROR' },
  RESULT_ACTIONS: { RESET: 'IDLE' },
  ERROR: { RESET: 'IDLE', START: 'DRAW_REQUEST' },
}

export function transitionAngelGiftReveal(phase: AngelGiftRevealPhase, event: AngelGiftRevealEvent): AngelGiftRevealPhase {
  return TRANSITIONS[phase][event] || phase
}

export function isAngelGiftDrawLocked(phase: AngelGiftRevealPhase) {
  return phase !== 'IDLE' && phase !== 'ERROR'
}

export function isAngelGiftRevealActive(phase: AngelGiftRevealPhase) {
  return phase !== 'IDLE' && phase !== 'ERROR'
}

export function angelGiftRevealHeading(isNewBadge: boolean, isDuplicate: boolean) {
  if (isNewBadge) return '获得新勋章'
  if (isDuplicate) return '重复收藏'
  return '本次结果'
}
