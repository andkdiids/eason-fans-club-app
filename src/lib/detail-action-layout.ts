export const DETAIL_ACTION_WIDTH = 68
export const DETAIL_ACTION_HEIGHT = 56
export const DETAIL_ACTION_ICON_SLOT = 28
export const DETAIL_ACTION_ICON_SIZE = 24

export function detailActionText(count: number | null | undefined, emptyLabel: string) {
  return typeof count === 'number' && Number.isFinite(count) && count > 0
    ? String(count)
    : emptyLabel
}
