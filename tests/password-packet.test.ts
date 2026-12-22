import test from 'node:test'
import assert from 'node:assert/strict'
import {
  attemptScope,
  blockReason,
  claimBody,
  combined,
  confirmed,
  isLucky,
  mergePage,
  rewardLines,
  type Packet,
  type Receipt,
  type Details,
} from '../src/lib/password-packet'
import { getEcenterRoute, includeRequiredMobileEcenterFeatures } from '../src/lib/phase6a'

const p: Packet = {
  id: 'p',
  name: 'test',
  theme: 'WINE',
  startsAt: '2026-01-01',
  endsAt: null,
  status: 'ACTIVE',
  remaining: 3,
  recipients: 0,
  perUser: 1,
  mine: [],
}
const receipt: Receipt = {
  id: 'r',
  packetId: p.id,
  createdAt: '2026-01-02',
  status: 'GRANTED',
  pointsAmount: 127,
  reward: { type: 'POINTS', pointsAmount: 127 },
}
const combo: Receipt = {
  ...receipt,
  reward: {
    type: combined,
    lucky: true,
    groupName: '奖组',
    pointsAmount: 127,
    bonuses: [
      { kind: 'BADGE', id: '1', name: '纪念章', status: 'GRANTED' },
      { kind: 'AVATAR_FRAME', id: '2', name: '花框', status: 'ALREADY_OWNED' },
      { kind: 'SHUN_ITEM', name: '任我顺', code: 'TARGET_FRIEND', quantity: 3, status: 'GRANTED' },
    ],
  },
}
test('one native destination, preserving a hidden server preference', () => {
  const rows = includeRequiredMobileEcenterFeatures([
    { featureKey: 'PASSWORD_PACKET', href: '/', label: '红包', hidden: true },
  ]).filter((r) => r.featureKey === 'PASSWORD_PACKET')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].hidden, true)
  assert.equal(getEcenterRoute(rows[0]), '/password-packet')
})
test('claim key binds actor, packet and last receipt; retries preserve the key', () => {
  const first = attemptScope('u', p)
  assert.notEqual(first, attemptScope('v', p))
  assert.notEqual(first, attemptScope('u', { ...p, id: 'p2' }))
  assert.notEqual(first, attemptScope('u', { ...p, mine: [receipt] }))
  assert.deepEqual(claimBody(p, '  你好\n', 'key'), {
    action: 'CLAIM',
    password: '你好',
    requestKey: 'key',
    packetId: 'p',
  })
  const next = claimBody({ ...p, rewardMode: combined, mine: [combo] }, 'x', 'key')
  assert.equal(next.previousReceiptId, 'r')
  assert.equal(next.protocol, 'COMBINED_RECEIPT_V1')
})
test('never reveal on mismatched, incomplete or unconfirmed responses', () => {
  assert.ok(confirmed(receipt, 'p'))
  assert.ok(confirmed(combo, 'p', combined))
  assert.ok(!confirmed(receipt, 'other'))
  assert.ok(!confirmed(receipt, 'p', combined))
  for (const change of [
    { id: '' },
    { pointsAmount: -1 },
    { pointsAmount: 128 },
    { status: 'CONFIRMING' },
    { state: 'UNKNOWN' },
    { reward: { ...combo.reward, bonuses: [null] } },
  ]) {
    assert.equal(confirmed({ ...combo, ...change } as Receipt, 'p', combined), false)
  }
})
test('all grant and duplicate statuses, no amount inferred', () => {
  assert.equal(rewardLines(combo), '挂号费 +127\n纪念章 ×1\n花框（已拥有，未重复发放）\n任我顺 ×3')
  assert.equal(rewardLines({ pointsAmount: 0, reward: { code: 'DOUBLE_AMOUNT', quantity: 2 } }), '碌卡 ×2')
  assert.equal(
    rewardLines({ pointsAmount: 12, reward: { badgeName: '章', badgeConverted: true } }),
    '挂号费 +12\n章（已折算）',
  )
})
test('server availability, quota and pending proof control opening', () => {
  for (const status of ['ENDED', 'CANCELLED', 'SCHEDULED', 'SOLD_OUT', 'DRAFT'])
    assert.ok(blockReason({ ...p, status }))
  assert.ok(blockReason({ ...p, claimPaused: true }))
  assert.ok(blockReason({ ...p, remaining: 0 }))
  assert.equal(blockReason({ ...p, mine: [receipt] }), '已领取')
  assert.equal(blockReason({ ...p, perUser: 3, mine: [combo, { ...receipt, status: 'IN_HISTORY' }] }), '')
  assert.equal(blockReason({ ...p, perUser: 2, mine: [{ ...receipt, status: 'CONFIRMING' }] }), '到账确认中')
})
test('combined lucky label uses server group only; page overlap removed', () => {
  const row = { slot: 1, nickname: 'test', createdAt: receipt.createdAt, pointsAmount: 999 }
  const d: Details = { ...p, showClaims: true, records: [row], luckySlot: 1 }
  assert.ok(isLucky(d, row))
  assert.ok(!isLucky({ ...d, rewardMode: combined }, row))
  assert.ok(isLucky({ ...d, rewardMode: combined }, { ...row, slot: 2, isLucky: true, pointsAmount: 0 }))
  assert.equal(mergePage(d, { ...d, records: [row, { ...row, slot: 2 }] }).records.length, 2)
  assert.throws(() => mergePage(d, { ...d, id: 'another' }))
})
