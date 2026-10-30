export type AngelGiftConfirmableDrawCount = 1 | 5 | 10
export type AngelGiftDrawConfirmationKind = 'completedSingle' | 'five' | 'ten'

export const ANGEL_GIFT_DRAW_CONFIRMATION_KEYS: Readonly<Record<AngelGiftDrawConfirmationKind, string>> = {
  completedSingle: 'angelGiftSkipCompletedSingleConfirmDate',
  five: 'angelGiftSkipFiveDrawConfirmDate',
  ten: 'angelGiftSkipTenDrawConfirmDate',
}

export type AngelGiftDrawConfirmation = Readonly<{
  kind: AngelGiftDrawConfirmationKind
  count: AngelGiftConfirmableDrawCount
  title: string
  message: string
  campaignId: string
}>

export type AngelGiftConfirmationStore = Readonly<{
  getItemAsync: (key: string) => Promise<string | null>
  setItemAsync: (key: string, value: string) => Promise<void>
}>

export function localCalendarDateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getAngelGiftDrawConfirmation(
  count: AngelGiftConfirmableDrawCount,
  drawCost: number,
  ownedCount: number,
  totalCount: number,
  campaignId: string,
): AngelGiftDrawConfirmation | null {
  const isComplete = totalCount > 0 && ownedCount >= totalCount
  if (count === 1 && !isComplete) return null

  if (count === 1) {
    return {
      kind: 'completedSingle',
      count,
      campaignId,
      title: '本期勋章已集齐',
      message: '你已拥有本期全部勋章，继续抽取仍可能获得重复勋章。',
    }
  }

  const cost = drawCost * count
  const message = isComplete
    ? `你已拥有本期全部勋章。本次将消耗 ${cost} 挂号费进行 ${count} 连抽，仍可能获得重复勋章。`
    : `本次将消耗 ${cost} 挂号费进行 ${count} 连抽。`
  return {
    kind: count === 5 ? 'five' : 'ten',
    count,
    campaignId,
    title: `确认 ${count} 连抽？`,
    message,
  }
}

export async function isAngelGiftDrawConfirmationSkippedToday(
  kind: AngelGiftDrawConfirmationKind,
  store: AngelGiftConfirmationStore,
  now = new Date(),
) {
  return (await store.getItemAsync(ANGEL_GIFT_DRAW_CONFIRMATION_KEYS[kind])) === localCalendarDateKey(now)
}

export async function saveAngelGiftDrawConfirmationSkipToday(
  kind: AngelGiftDrawConfirmationKind,
  store: AngelGiftConfirmationStore,
  now = new Date(),
) {
  await store.setItemAsync(ANGEL_GIFT_DRAW_CONFIRMATION_KEYS[kind], localCalendarDateKey(now))
}
