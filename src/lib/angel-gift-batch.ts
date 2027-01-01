import type { AngelGiftCampaignOption, AngelGiftDrawCount } from '@/src/types/angel-gift'

export type PendingAngelGiftDraw = { campaignId: string; drawCount: AngelGiftDrawCount; idempotencyKey: string }

/** Neutral luminance with slight dimming and preserved alpha/detail. */
export const UNOWNED_BADGE_COLOR_MATRIX = [0.1701, 0.5722, 0.0578, 0, 0.02, 0.1701, 0.5722, 0.0578, 0, 0.02, 0.1701, 0.5722, 0.0578, 0, 0.02, 0, 0, 0, 0.82, 0]

/** Keep the server's order; the app exposes at most two active pools. */
export function visibleAngelGiftCampaigns(options: readonly AngelGiftCampaignOption[]) {
  return options.filter((option) => option.status === 'ACTIVE').slice(0, 2)
}

export function canSwitchAngelGiftCampaign(current: string | null, target: string, busy: boolean) {
  return Boolean(target) && current !== target && !busy
}

export function isAngelGiftCampaignBound(selected: string | null, loaded: string | null) {
  return Boolean(selected && loaded && selected === loaded)
}

export function parsePendingAngelGiftDraw(raw: string | null): PendingAngelGiftDraw | null {
  if (raw === null) return null
  let value: unknown
  try { value = JSON.parse(raw) } catch { throw new Error('INVALID_PENDING_DRAW') }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('INVALID_PENDING_DRAW')
  const data = value as Record<string, unknown>
  if (typeof data.campaignId !== 'string' || !data.campaignId || typeof data.idempotencyKey !== 'string' || !data.idempotencyKey || ![1, 5, 10].includes(data.drawCount as number)) throw new Error('INVALID_PENDING_DRAW')
  return { campaignId: data.campaignId, idempotencyKey: data.idempotencyKey, drawCount: data.drawCount as AngelGiftDrawCount }
}

/** These server errors are thrown before commit or roll back the draw transaction. */
export function isDefinitiveAngelGiftDrawRejection(code: string) {
  return ['INSUFFICIENT_POINTS', 'DAILY_LIMIT_REACHED', 'TOTAL_LIMIT_REACHED', 'CAMPAIGN_NOT_FOUND', 'CAMPAIGN_DRAFT', 'CAMPAIGN_NOT_STARTED', 'CAMPAIGN_PAUSED', 'CAMPAIGN_ENDED', 'INVALID_PRIZE_POOL', 'NO_ENABLED_PRIZES', 'UNSUPPORTED_PRIZE_TYPE', 'INVALID_DRAW_COUNT'].includes(code)
}

/** Only an authenticated terminal response for the original receipt can clear recovery. */
export function isConfirmedVoidedAngelGiftDraw(status: number, code: string) {
  return status === 409 && code === 'DRAW_RESULT_VOIDED'
}

export function canAffordAngelGiftDraw(balance: number, unitCost: number, remaining: number | null, count: AngelGiftDrawCount) {
  return Number.isSafeInteger(balance) && Number.isSafeInteger(unitCost) && unitCost > 0 && Number.isSafeInteger(unitCost * count)
    && balance >= unitCost * count && (remaining === null || remaining >= count)
}

export function createPendingDrawRepository(store: { getItemAsync: (key: string) => Promise<string | null>; setItemAsync: (key: string, value: string) => Promise<void>; deleteItemAsync: (key: string) => Promise<void> }, keyFor: (userId: string) => Promise<string>) {
  return {
    read: async (userId: string) => parsePendingAngelGiftDraw(await store.getItemAsync(await keyFor(userId))),
    save: async (userId: string, pending: PendingAngelGiftDraw) => store.setItemAsync(await keyFor(userId), JSON.stringify(pending)),
    clear: async (userId: string) => store.deleteItemAsync(await keyFor(userId)),
    clearMatching: async (userId: string, expected: PendingAngelGiftDraw) => {
      const key = await keyFor(userId)
      const current = parsePendingAngelGiftDraw(await store.getItemAsync(key))
      if (!current || current.campaignId !== expected.campaignId || current.drawCount !== expected.drawCount || current.idempotencyKey !== expected.idempotencyKey) return false
      await store.deleteItemAsync(key)
      return true
    },
  }
}
