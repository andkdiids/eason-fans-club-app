import { parseShelf } from '../lib/angel-cd'
import { isBadgeMotionPoster } from '../lib/badge-motion-poster'
import { ApiError, apiClient, type ApiClient } from '@/src/api/client'
import type {
  AngelGiftDraw,
  AngelGiftDrawResponse,
  AngelGiftDuplicateSummary,
  AngelGiftHistoryItem,
  AngelGiftHistoryPage,
  AngelGiftPageData,
  AngelGiftVisibleBadge,
  AngelGiftRecycleAllResult,
  AngelGiftDrawCount,
} from '@/src/types/angel-gift'

export type AngelGiftApiClient = Pick<ApiClient, 'get' | 'post'>

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function contractError() {
  return new ApiError(502, 'API_CONTRACT_ERROR', '天使的礼物服务返回的数据暂不可用')
}

function stringValue(value: unknown): string {
  if (typeof value !== 'string') throw contractError()
  return value
}

function nullableString(value: unknown): string | null {
  if (value === null || typeof value === 'string') return value
  throw contractError()
}

function numberValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw contractError()
  return value
}

function nullableNumber(value: unknown): number | null {
  if (value === null) return null
  return numberValue(value)
}

function booleanValue(value: unknown): boolean {
  if (typeof value !== 'boolean') throw contractError()
  return value
}

function parseDuplicateSummary(value: unknown): AngelGiftDuplicateSummary {
  if (!isRecord(value) || !Array.isArray(value.byBadge)) throw contractError()
  return {
    total: numberValue(value.total),
    required: nullableNumber(value.required),
    recyclableCount: numberValue(value.recyclableCount),
    recyclableReward: numberValue(value.recyclableReward),
    recyclableTypeCount: numberValue(value.recyclableTypeCount),
    byBadge: value.byBadge.map((entry) => {
      if (!isRecord(entry)) throw contractError()
      return { badgeId: stringValue(entry.badgeId), badgeName: stringValue(entry.badgeName), imageUrl: nullableString(entry.imageUrl), quantity: numberValue(entry.quantity) }
    }),
  }
}

function parseVisibleBadge(value: unknown): AngelGiftVisibleBadge {
  if (!isRecord(value)) throw contractError()
  return {
    id: stringValue(value.id),
    name: stringValue(value.name),
    imageUrl: nullableString(value.imageUrl),
    rarity: stringValue(value.rarity),
    isHidden: booleanValue(value.isHidden),
    ...(value.motion === true && value.isHidden === false ? { motion: true } : {}),
    isReward: value.isReward === undefined ? undefined : booleanValue(value.isReward),
    isOwned: booleanValue(value.isOwned),
    obtainedAt: nullableString(value.obtainedAt),
  }
}

function parseHistoryItem(value: unknown): AngelGiftHistoryItem {
  if (!isRecord(value) || (value.kind !== 'DRAW' && value.kind !== 'RECYCLE')) throw contractError()
  return {
    id: stringValue(value.id),
    kind: value.kind,
    createdAt: stringValue(value.createdAt),
    ...(value.result === undefined ? {} : { result: stringValue(value.result) }),
    ...(value.rewardAmount === undefined ? {} : { rewardAmount: nullableNumber(value.rewardAmount) }),
    ...(value.balanceAfter === undefined ? {} : { balanceAfter: numberValue(value.balanceAfter) }),
  }
}

function parsePageData(value: unknown): AngelGiftPageData {
  if (!isRecord(value) || !('campaign' in value) || !Array.isArray(value.history)) throw contractError()
  let user: AngelGiftPageData['user'] = null
  if (value.user !== null) {
    if (!isRecord(value.user)) throw contractError()
    user = {
      balance: numberValue(value.user.balance),
      todayCount: numberValue(value.user.todayCount),
      totalCount: numberValue(value.user.totalCount),
    }
  }

  let campaign: AngelGiftPageData['campaign'] = null
  if (value.campaign !== null) {
    const source = value.campaign
    if (!isRecord(source)) throw contractError()
    const rawCollection = source.collection
    if (!isRecord(rawCollection)) throw contractError()
    const visibleBadges = rawCollection.visibleBadges
    if (!Array.isArray(visibleBadges)) throw contractError()
    const collection = rawCollection
    const cdShelf = parseShelf(source)
    const publicMotionIds = new Set([...(cdShelf?.prizes || []), ...(cdShelf?.cabinet || [])].filter(disc => disc.motion && !disc.hidden).map(disc => disc.badgeId))
    campaign = {
      cdShelf,
      id: stringValue(source.id),
      title: stringValue(source.title),
      subtitle: nullableString(source.subtitle),
      description: nullableString(source.description),
      status: stringValue(source.status),
      startsAt: nullableString(source.startsAt),
      endsAt: nullableString(source.endsAt),
      drawCost: numberValue(source.drawCost),
      dailyDrawLimit: nullableNumber(source.dailyDrawLimit),
      totalDrawLimit: nullableNumber(source.totalDrawLimit),
      prizePoolValid: booleanValue(source.prizePoolValid),
      collection: {
        visibleBadges: visibleBadges.map(parseVisibleBadge).map(badge => !badge.isHidden && (publicMotionIds.has(badge.id) || isBadgeMotionPoster(badge.imageUrl)) ? { ...badge, motion: true } : badge),
        visibleOwnedCount: numberValue(collection.visibleOwnedCount),
        visibleTotalCount: numberValue(collection.visibleTotalCount),
        collectionComplete: booleanValue(collection.collectionComplete),
        hiddenRevealedCount: numberValue(collection.hiddenRevealedCount),
        collectionRewardRevealed: booleanValue(collection.collectionRewardRevealed),
      },
    }
  }

  let upcomingCampaign: AngelGiftPageData['upcomingCampaign'] = null
  if (value.upcomingCampaign !== null) {
    if (!isRecord(value.upcomingCampaign)) throw contractError()
    const source = value.upcomingCampaign
    upcomingCampaign = {
      id: stringValue(source.id),
      title: stringValue(source.title),
      subtitle: nullableString(source.subtitle),
      description: nullableString(source.description),
      startsAt: nullableString(source.startsAt),
      endsAt: nullableString(source.endsAt),
      visualUrl: nullableString(source.visualUrl),
    }
  }

  return {
    moduleName: stringValue(value.moduleName),
    moduleSubtitle: stringValue(value.moduleSubtitle),
    isAuthenticated: booleanValue(value.isAuthenticated),
    user,
    campaign,
    campaignOptions: value.campaignOptions === undefined ? [] : (() => {
      if (!Array.isArray(value.campaignOptions)) throw contractError()
      return value.campaignOptions.map((option) => {
        if (!isRecord(option)) throw contractError()
        return { id: stringValue(option.id), title: stringValue(option.title), status: stringValue(option.status), drawCost: numberValue(option.drawCost), remainingDraws: nullableNumber(option.remainingDraws), availability: stringValue(option.availability) }
      })
    })(),
    upcomingCampaign,
    history: value.history.map(parseHistoryItem),
    historyHasMore: booleanValue(value.historyHasMore),
    // Older Server responses may not include the shelf; unknown is not displayed as zero.
    duplicate: value.duplicate === undefined || value.duplicate === null ? null : parseDuplicateSummary(value.duplicate),
  }
}

function parsePageEnvelope(value: unknown): AngelGiftPageData {
  if (!isRecord(value) || value.ok !== true) throw contractError()
  return parsePageData(value.data)
}

function parseDraw(value: unknown): AngelGiftDraw {
  if (!isRecord(value)) throw contractError()
  let badge: AngelGiftDraw['badge'] = null
  if (value.badge !== null) {
    if (!isRecord(value.badge)) throw contractError()
    badge = {
      ...(value.badge.motion === true ? { motion: true } : {}),
      ...(typeof value.badge.serial === 'string' ? { serial:value.badge.serial } : {}),
      id: stringValue(value.badge.id),
      name: stringValue(value.badge.name),
      imageUrl: nullableString(value.badge.imageUrl),
      rarity: nullableString(value.badge.rarity),
    }
  }
  return {
    id: stringValue(value.id),
    campaignId: stringValue(value.campaignId),
    campaignTitle: stringValue(value.campaignTitle),
    drawCost: numberValue(value.drawCost),
    ...(typeof value.playbackPrizeId === 'string' ? { playbackPrizeId: value.playbackPrizeId } : {}),
    ...(value.isHiddenBadge === true ? {isHiddenBadge:true}:{}),
    ...(typeof value.animationRarity === 'string' ? { animationRarity: value.animationRarity } : {}),
    prizeType: stringValue(value.prizeType),
    prizeName: stringValue(value.prizeName),
    badge,
    rewardAmount: nullableNumber(value.rewardAmount),
    resultType: stringValue(value.resultType),
    isNewBadge: booleanValue(value.isNewBadge),
    isDuplicate: booleanValue(value.isDuplicate),
    duplicateQuantity: numberValue(value.duplicateQuantity),
    balanceBefore: numberValue(value.balanceBefore),
    balanceAfter: numberValue(value.balanceAfter),
    drawAt: stringValue(value.drawAt),
  }
}

function parseDrawEnvelope(value: unknown, expectedCount: AngelGiftDrawCount, campaignId: string): AngelGiftDrawResponse {
  if (!isRecord(value) || value.ok !== true || !isRecord(value.data)) throw contractError()
  const data = value.data
  const draws = Array.isArray(data.draws) ? data.draws.map(parseDraw) : []
  const results = draws.length ? draws : expectedCount === 1 ? [parseDraw(data.draw)] : []
  if (results.length !== expectedCount || results.some((item) => item.campaignId !== campaignId) || new Set(results.map((item) => item.id)).size !== results.length) throw contractError()
  const draw = results[0]
  return {
    duplicateRequest: booleanValue(data.duplicateRequest),
    draws: results,
    draw,
    balance: numberValue(data.balance),
    duplicateTotal: numberValue(data.duplicateTotal),
    duplicateRequired: nullableNumber(data.duplicateRequired),
    page: data.page === null ? null : parsePageData(data.page),
  }
}

function parseHistoryEnvelope(value: unknown): AngelGiftHistoryPage {
  if (!isRecord(value) || value.ok !== true || !isRecord(value.data) || !Array.isArray(value.data.items)) throw contractError()
  return {
    items: value.data.items.map(parseHistoryItem),
    page: numberValue(value.data.page),
    pageSize: numberValue(value.data.pageSize),
    hasMore: booleanValue(value.data.hasMore),
  }
}

function parseRecycleAllEnvelope(value: unknown): AngelGiftRecycleAllResult {
  if (!isRecord(value) || value.ok !== true || !isRecord(value.data)) throw contractError()
  const data = value.data
  return {
    duplicateRequest: booleanValue(data.duplicateRequest),
    campaignId: stringValue(data.campaignId),
    recycledCount: numberValue(data.recycledCount),
    recycledTypeCount: nullableNumber(data.recycledTypeCount),
    rewardAmount: numberValue(data.rewardAmount),
    balance: numberValue(data.balance),
    duplicateTotal: numberValue(data.duplicateTotal),
    page: data.page === null ? null : parsePageData(data.page),
  }
}

export function createAngelGiftApi(client: AngelGiftApiClient = apiClient) {
  return {
    status: async (campaignId?: string) => parsePageEnvelope(await client.get<unknown>(campaignId ? '/api/angel-gift?' + new URLSearchParams({ campaignId }).toString() : '/api/angel-gift', { authenticated: true })),
    history: async (campaignId: string, page: number) => {
      const params = new URLSearchParams({ campaignId, page: String(page), pageSize: '10' })
      return parseHistoryEnvelope(await client.get<unknown>('/api/angel-gift/history?' + params.toString(), { authenticated: true }))
    },
    committed: async (input: { campaignId: string; idempotencyKey: string; drawCount: AngelGiftDrawCount }) => {
      try {
        const envelope = await client.post<unknown>('/api/angel-gift/draw-result', input, { authenticated: true })
        if (!isRecord(envelope) || !isRecord(envelope.data) || envelope.data.duplicateRequest !== true) throw contractError()
        return parseDrawEnvelope({ ...envelope, data: { ...envelope.data, page: null } }, input.drawCount, input.campaignId)
      } catch (error) {
        if (error instanceof ApiError && error.status === 404 && error.code === 'DRAW_RESULT_PENDING') return null
        throw error
      }
    },
    draw: async (input: { campaignId: string; idempotencyKey: string; drawCount?: AngelGiftDrawCount }) => parseDrawEnvelope(await client.post<unknown>(
      '/api/angel-gift',
      { campaignId: input.campaignId, idempotencyKey: input.idempotencyKey, drawCount: input.drawCount ?? 1 },
      { authenticated: true },
    ), input.drawCount ?? 1, input.campaignId),
    recycleAll: async (idempotencyKey: string, campaignId?: string) => parseRecycleAllEnvelope(await client.post<unknown>(
      '/api/angel-gift/recycle/all',
      { idempotencyKey, ...(campaignId ? { campaignId } : {}) },
      { authenticated: true },
    )),
  }
}

export const angelGiftApi = createAngelGiftApi()
