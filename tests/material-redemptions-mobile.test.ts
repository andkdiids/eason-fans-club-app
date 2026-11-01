import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { parseMaterialDetail, parseMaterialExchange, parseMaterialOrders, parsePublicMaterials } from '../src/api/material-redemptions'

const root = path.resolve(__dirname, '..')

const material = {
  id: 'material-1', title: '礼物', description: '说明', coverImageUrl: null, instructions: '领取方式',
  cost: 12, stockTotal: 20, stockRemaining: 4, perUserLimit: 1,
  exchangeStartAt: '2026-10-01T00:00:00.000Z', exchangeEndAt: '2026-11-01T00:00:00.000Z', redeemEndAt: '2026-11-05T00:00:00.000Z',
  status: 'PUBLISHED', state: 'ACTIVE', stateLabel: '兑换中', isActivityBound: false,
  linkedActivity: null, rules: [],
}

const order = {
  id: 'order-1', materialId: 'material-1', material: {
    id: 'material-1', title: '礼物', coverImageUrl: null,
    exchangeStartAt: material.exchangeStartAt, exchangeEndAt: material.exchangeEndAt, redeemEndAt: material.redeemEndAt,
  }, quantity: 1, unitCost: 12, totalCost: 12, status: 'SUCCESS', statusLabel: '待领取',
  linkedActivity: null, redeemCode: 'ECFC-123456', redeemToken: 'sensitive-token-must-not-reach-ui',
  createdAt: '2026-10-31T10:00:00.000Z', redeemedAt: null, expiredAt: null,
}

test('mobile catalogue and detail parse the real Web API envelopes', () => {
  assert.equal(parsePublicMaterials({ materials: [material] })[0]?.title, '礼物')
  const detail = parseMaterialDetail({ material: {
    ...material,
    currentBalance: 100,
    eligibility: { qualified: true, reasons: [], progress: [], priorQuantity: 0, remainingUserQuota: 1, balanceEnough: true, canExchange: true },
    activityRegistration: null,
  } })
  assert.equal(detail.material.id, 'material-1')
  assert.equal(detail.currentBalance, 100)
  assert.equal(detail.eligibility?.canExchange, true)
})

test('my orders and exchange parse server-confirmed order data without exposing the private redeem token', () => {
  const parsedOrders = parseMaterialOrders({ orders: [order] })
  const parsedExchange = parseMaterialExchange({ ok: true, order })
  assert.equal(parsedOrders[0]?.redeemCode, 'ECFC-123456')
  assert.equal(parsedExchange.id, 'order-1')
  assert.equal('redeemToken' in (parsedOrders[0] as unknown as Record<string, unknown>), false)
  assert.equal('redeemToken' in (parsedExchange as unknown as Record<string, unknown>), false)
})

test('mobile redemption routes expose catalogue, details and the account-owned orders while keeping exchange server authoritative', () => {
  for (const route of [
    'app/material-redemptions/index.tsx',
    'app/material-redemptions/[materialId].tsx',
    'app/material-redemptions/me.tsx',
    'app/material-redemptions/[orderId].tsx',
  ]) assert.equal(existsSync(path.join(root, route)), true, route)
  const detail = readFileSync(path.join(root, 'app/material-redemptions/[materialId].tsx'), 'utf8')
  assert.match(detail, /materialRedemptionsApi\.exchange\(id, \{ quantity: 1, idempotencyKey: operationKey \}\)/)
  assert.match(detail, /sessionGenerationRef\.current !== operationSessionGeneration/)
  assert.match(detail, /exchangeGeneration\.current !== operationGeneration/)
  assert.match(detail, /exchangeGeneration\.current \+= 1[\s\S]*idempotencyKey\.current = null[\s\S]*setOrder\(null\)/)
  assert.match(detail, /eligibility\?\.canExchange === true/)
  assert.match(detail, /查看我的兑换/)
  const orderScreen = readFileSync(path.join(root, 'app/material-redemptions/[orderId].tsx'), 'utf8')
  assert.match(orderScreen, /order\.redeemCode/)
  assert.doesNotMatch(orderScreen, /redeemToken/)
})
