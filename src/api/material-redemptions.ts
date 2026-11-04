import { apiClient } from '@/src/api/client'

export type PublicMaterial = Readonly<{
  id: string
  title: string
  description: string
  coverImageUrl: string | null
  instructions: string
  cost: number
  stockTotal: number
  stockRemaining: number
  perUserLimit: number
  exchangeStartAt: string
  exchangeEndAt: string
  redeemEndAt: string
  status: string
  state: string
  stateLabel: string
  isActivityBound: boolean
  linkedActivity: Readonly<{ id: string; title: string; startsAt: string | null; endsAt: string | null; registrationFee: number }> | null
  rules: readonly Readonly<{ type: string; operator: string; label: string }>[]
}>

export type MaterialEligibility = Readonly<{
  qualified: boolean
  reasons: readonly string[]
  progress: readonly Readonly<{ type: string; operator: string; actual: string | number | boolean; qualified: boolean }>[]
  priorQuantity: number
  remainingUserQuota: number
  balanceEnough: boolean
  canExchange: boolean
}>

export type MaterialDetail = Readonly<{
  material: PublicMaterial
  currentBalance: number | null
  eligibility: MaterialEligibility | null
  activityRegistration: Readonly<{ status: string; paidRegistrationFee: number; verifiedAt: string | null; checkedInAt: string | null }> | null
}>

export type MaterialOrder = Readonly<{
  id: string
  materialId: string
  material: Readonly<{ id: string; title: string; coverImageUrl: string | null; exchangeStartAt: string; exchangeEndAt: string; redeemEndAt: string }>
  quantity: number
  unitCost: number
  totalCost: number
  status: string
  statusLabel: string
  linkedActivity: Readonly<{ id: string; title: string; startsAt: string | null; endsAt: string | null }> | null
  redeemCode: string
  createdAt: string
  redeemedAt: string | null
  expiredAt: string | null
}>

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function number(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function parseMaterial(value: unknown): PublicMaterial {
  const row = record(value)
  if (!row || typeof row.id !== 'string' || typeof row.title !== 'string') throw new Error('INVALID_MATERIAL_RESPONSE')
  const linked = record(row.linkedActivity)
  const rules = Array.isArray(row.rules) ? row.rules.flatMap((item) => {
    const rule = record(item)
    return rule && typeof rule.label === 'string' ? [{ type: text(rule.type), operator: text(rule.operator), label: rule.label }] : []
  }) : []
  return {
    id: row.id,
    title: row.title,
    description: text(row.description),
    coverImageUrl: nullableText(row.coverImageUrl),
    instructions: text(row.instructions),
    cost: number(row.cost),
    stockTotal: number(row.stockTotal),
    stockRemaining: number(row.stockRemaining),
    perUserLimit: number(row.perUserLimit),
    exchangeStartAt: text(row.exchangeStartAt),
    exchangeEndAt: text(row.exchangeEndAt),
    redeemEndAt: text(row.redeemEndAt),
    status: text(row.status),
    state: text(row.state),
    stateLabel: text(row.stateLabel, '状态待更新'),
    isActivityBound: row.isActivityBound === true,
    linkedActivity: linked && typeof linked.id === 'string' && typeof linked.title === 'string' ? {
      id: linked.id,
      title: linked.title,
      startsAt: nullableText(linked.startsAt),
      endsAt: nullableText(linked.endsAt),
      registrationFee: number(linked.registrationFee),
    } : null,
    rules,
  }
}

export function parsePublicMaterials(payload: unknown): PublicMaterial[] {
  const root = record(payload)
  if (!Array.isArray(root?.materials)) throw new Error('INVALID_MATERIAL_LIST_RESPONSE')
  return root.materials.map(parseMaterial)
}

export function parseMaterialDetail(payload: unknown): MaterialDetail {
  const root = record(payload)
  // The Web API returns { material: { ...publicMaterial, eligibility,
  // activityRegistration, currentBalance } }; accept the envelope-level
  // fields too for older compatible responses.
  const materialValue = record(root?.material)
  const eligibility = record(root?.eligibility) ?? record(materialValue?.eligibility)
  const registration = record(root?.activityRegistration) ?? record(materialValue?.activityRegistration)
  const progress = Array.isArray(eligibility?.progress) ? eligibility.progress.flatMap((item) => {
    const row = record(item)
    if (!row || typeof row.qualified !== 'boolean') return []
    const actual = row.actual
    if (typeof actual !== 'string' && typeof actual !== 'number' && typeof actual !== 'boolean') return []
    return [{ type: text(row.type), operator: text(row.operator), actual, qualified: row.qualified }]
  }) : []
  return {
    material: parseMaterial(materialValue),
    currentBalance: typeof root?.currentBalance === 'number'
      ? root.currentBalance
      : typeof materialValue?.currentBalance === 'number' ? materialValue.currentBalance : null,
    eligibility: eligibility ? {
      qualified: eligibility.qualified === true,
      reasons: Array.isArray(eligibility.reasons) ? eligibility.reasons.filter((item): item is string => typeof item === 'string') : [],
      progress,
      priorQuantity: number(eligibility.priorQuantity),
      remainingUserQuota: number(eligibility.remainingUserQuota),
      balanceEnough: eligibility.balanceEnough === true,
      canExchange: eligibility.canExchange === true,
    } : null,
    activityRegistration: registration && typeof registration.status === 'string' ? {
      status: registration.status,
      paidRegistrationFee: number(registration.paidRegistrationFee),
      verifiedAt: nullableText(registration.verifiedAt),
      checkedInAt: nullableText(registration.checkedInAt),
    } : null,
  }
}

function parseOrder(value: unknown): MaterialOrder {
  const row = record(value)
  const material = record(row?.material)
  if (!row || typeof row.id !== 'string' || typeof row.materialId !== 'string' || !material || typeof material.title !== 'string') {
    throw new Error('INVALID_MATERIAL_ORDER_RESPONSE')
  }
  const linked = record(row.linkedActivity)
  return {
    id: row.id,
    materialId: row.materialId,
    material: {
      id: text(material.id), title: material.title, coverImageUrl: nullableText(material.coverImageUrl),
      exchangeStartAt: text(material.exchangeStartAt), exchangeEndAt: text(material.exchangeEndAt), redeemEndAt: text(material.redeemEndAt),
    },
    quantity: number(row.quantity),
    unitCost: number(row.unitCost),
    totalCost: number(row.totalCost),
    status: text(row.status),
    statusLabel: text(row.statusLabel, '状态待更新'),
    linkedActivity: linked && typeof linked.id === 'string' && typeof linked.title === 'string'
      ? { id: linked.id, title: linked.title, startsAt: nullableText(linked.startsAt), endsAt: nullableText(linked.endsAt) }
      : null,
    redeemCode: text(row.redeemCode),
    createdAt: text(row.createdAt),
    redeemedAt: nullableText(row.redeemedAt),
    expiredAt: nullableText(row.expiredAt),
  }
}

export function parseMaterialOrders(payload: unknown): MaterialOrder[] {
  const root = record(payload)
  if (!Array.isArray(root?.orders)) throw new Error('INVALID_MATERIAL_ORDERS_RESPONSE')
  return root.orders.map(parseOrder)
}

export function parseMaterialExchange(payload: unknown): MaterialOrder {
  const root = record(payload)
  if (root?.ok !== true) throw new Error('MATERIAL_EXCHANGE_NOT_CONFIRMED')
  return parseOrder(root.order)
}

export const materialRedemptionsApi = {
  list: (client = apiClient) => client.get<PublicMaterial[]>('/api/material-redemptions', { authenticated: true }, parsePublicMaterials),
  detail: (id: string) => apiClient.get<MaterialDetail>(`/api/material-redemptions/${encodeURIComponent(id)}`, { authenticated: true }, parseMaterialDetail),
  mine: () => apiClient.get<MaterialOrder[]>('/api/material-redemptions/me', { authenticated: true }, parseMaterialOrders),
  order: (id: string) => apiClient.get<MaterialOrder>(`/api/material-redemptions/orders/${encodeURIComponent(id)}`, { authenticated: true }, (payload) => {
    const root = record(payload)
    return parseOrder(root?.order)
  }),
  exchange: (id: string, input: { quantity: number; idempotencyKey: string }) => apiClient.post<MaterialOrder>(
    `/api/material-redemptions/${encodeURIComponent(id)}/exchange`, input, { authenticated: true }, parseMaterialExchange,
  ),
}
