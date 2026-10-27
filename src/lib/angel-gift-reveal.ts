import { ANGEL_GIFT_RARITY_ORDER } from './angel-gift-material'

export type AngelGiftRevealPhase =
  | 'IDLE'
  | 'REQUESTING'
  | 'GALAXY_CHARGE'
  | 'LIGHT_ACCELERATION'
  | 'FULLSCREEN_BURST'
  | 'RARITY_REVEAL'
  | 'WHITEOUT'
  | 'BADGE_POPUP'
  | 'RESULT_IDLE'
  | 'ERROR'

export type AngelGiftRevealEvent =
  | 'START'
  | 'REQUEST_STARTED'
  | 'READY'
  | 'ACCELERATION_COMPLETE'
  | 'BURST_COMPLETE'
  | 'RARITY_COMPLETE'
  | 'WHITEOUT_COMPLETE'
  | 'POPUP_COMPLETE'
  | 'SKIP'
  | 'RESET'
  | 'FAILED'

export const ANGEL_GIFT_REVEAL_RARITIES = ANGEL_GIFT_RARITY_ORDER

const TRANSITIONS: Readonly<Record<AngelGiftRevealPhase, Partial<Record<AngelGiftRevealEvent, AngelGiftRevealPhase>>>> = {
  IDLE: { START: 'REQUESTING' },
  REQUESTING: { REQUEST_STARTED: 'GALAXY_CHARGE', FAILED: 'ERROR', SKIP: 'RESULT_IDLE' },
  GALAXY_CHARGE: { READY: 'LIGHT_ACCELERATION', FAILED: 'ERROR', SKIP: 'RESULT_IDLE' },
  LIGHT_ACCELERATION: { ACCELERATION_COMPLETE: 'FULLSCREEN_BURST', FAILED: 'ERROR', SKIP: 'RESULT_IDLE' },
  FULLSCREEN_BURST: { BURST_COMPLETE: 'RARITY_REVEAL', FAILED: 'ERROR', SKIP: 'RESULT_IDLE' },
  RARITY_REVEAL: { RARITY_COMPLETE: 'WHITEOUT', FAILED: 'ERROR', SKIP: 'RESULT_IDLE' },
  WHITEOUT: { WHITEOUT_COMPLETE: 'BADGE_POPUP', FAILED: 'ERROR', SKIP: 'RESULT_IDLE' },
  BADGE_POPUP: { POPUP_COMPLETE: 'RESULT_IDLE', FAILED: 'ERROR', SKIP: 'RESULT_IDLE' },
  RESULT_IDLE: { RESET: 'IDLE' },
  ERROR: { RESET: 'IDLE', START: 'REQUESTING' },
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
