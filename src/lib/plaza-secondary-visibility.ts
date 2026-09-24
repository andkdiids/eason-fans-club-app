export const PLAZA_SECONDARY_TOP_THRESHOLD_DP = 16

export type PlazaSecondaryScrollState = {
  direction: -1 | 0 | 1
  distance: number
  collapsed: boolean
}

/** Visibility follows position only: reverse scrolling in the middle of the feed never reveals Secondary. */
export function advancePlazaSecondaryScrollState(
  _state: PlazaSecondaryScrollState,
  contentOffsetY: number,
  _deltaY: number,
): PlazaSecondaryScrollState {
  'worklet'

  return {
    direction: 0,
    distance: 0,
    collapsed: Math.max(0, contentOffsetY) > PLAZA_SECONDARY_TOP_THRESHOLD_DP,
  }
}
