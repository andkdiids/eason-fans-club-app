export const endpoint = '/api/redemption-codes/packets'
export const combined = 'COMBINED_V1'
export const busyMessage = '活动火爆，请稍后再试'
export const states: Record<string, string> = {
  ACTIVE: '进行中',
  SCHEDULED: '待开启',
  SOLD_OUT: '已抢光',
  ENDED: '已结束',
  CANCELLED: '已取消',
  NONE: '暂无活动',
}
type Bonus = { kind: string; status: string; name: string; quantity?: number; code?: string; id?: string }
type Reward = {
  type?: string
  groupName?: string
  lucky?: boolean
  bonuses?: Bonus[]
  pointsAmount?: number
  badgeName?: string
  badgeConverted?: boolean
  badgeAlreadyOwned?: boolean
  avatarFrame?: { name: string }
  frameAlreadyOwned?: boolean
  code?: string
  quantity?: number
}
type Award = {
  pointsAmount: number
  reward?: Reward
  rewardSnapshot?: Reward
  badgeName?: string
  badgeConverted?: boolean
}
export type Receipt = Award & {
  id: string
  packetId?: string
  createdAt: string
  packet?: { name: string }
  status: string
  state?: string
  packetStatus?: string
  recipients?: number
  remaining?: number | null
}
export type Packet = {
  id: string
  name: string
  theme: string
  description?: string
  coverUrl?: string
  blessing?: string
  startsAt: string
  endsAt: string | null
  status: string
  rewardMode?: string
  claimPaused?: boolean
  remaining: number | null
  recipients: number
  totalSlots?: number
  claimedSlots?: number
  perUser: number
  mine: Receipt[]
}
export type Claim = Award & {
  slot: number
  nickname: string
  avatarUrl?: string | null
  createdAt: string
  isLucky?: boolean
  isSelf?: boolean
}
export type Details = Omit<Packet, 'mine'> & {
  showClaims: boolean
  records: Claim[]
  nextCursor?: string | null
  nextBefore?: number | null
  luckySlot?: number | null
}
const items: Record<string, string> = {
  EXTRA_ATTEMPT: '顺手牵羊',
  FRIEND_GIFT: '天使的礼物',
  EXTRA_SUSPECT: '十面埋伏',
  REVENGE: '最佳损友',
  TARGET_FRIEND: '任我顺',
  DOUBLE_AMOUNT: '碌卡',
  RETRY_CAPTURE: '时光倒流',
}

function validBonus(b: Bonus) {
  if (!b || typeof b.name !== 'string' || !b.name.trim()) return false
  if (b.kind === 'SHUN_ITEM')
    return !!b.code && b.status === 'GRANTED' && Number.isSafeInteger(b.quantity) && Number(b.quantity) > 0
  return (
    ['BADGE', 'AVATAR_FRAME'].includes(b.kind) &&
    !!b.id &&
    ['GRANTED', 'ALREADY_OWNED', 'ALREADY_REDEEMED'].includes(b.status)
  )
}
export function confirmed(r: Receipt, packetId?: string, mode?: string) {
  if (
    !r?.id ||
    (packetId && packetId !== r.packetId) ||
    r.status !== 'GRANTED' ||
    (r.state !== undefined && r.state !== 'CONFIRMED') ||
    !Number.isFinite(Date.parse(r.createdAt)) ||
    !Number.isSafeInteger(r.pointsAmount) ||
    r.pointsAmount < 0
  )
    return false
  const w = r.reward ?? r.rewardSnapshot
  if (!w || (w.pointsAmount != null && w.pointsAmount !== r.pointsAmount)) return false
  if (mode === combined || w.type === combined)
    return (
      w.type === combined &&
      !!w.groupName?.trim() &&
      typeof w.lucky === 'boolean' &&
      w.pointsAmount === r.pointsAmount &&
      Array.isArray(w.bonuses) &&
      w.bonuses.every(validBonus) &&
      !!(r.pointsAmount || w.bonuses.length)
    )
  return !!(r.pointsAmount || w.badgeName || w.avatarFrame?.name || (w.code && w.quantity))
}
export function rewardLines(r: Award) {
  const w = r.reward ?? r.rewardSnapshot
  const lines = r.pointsAmount > 0 ? ['挂号费 +' + r.pointsAmount] : []
  if (w?.type === combined) {
    for (const b of w.bonuses ?? [])
      lines.push(
        b.name +
          (b.status === 'ALREADY_OWNED'
            ? '（已拥有，未重复发放）'
            : b.status === 'ALREADY_REDEEMED'
              ? '（已领取过，未重复发放）'
              : ' ×' + (b.quantity ?? 1)),
      )
  } else {
    const badge = w?.badgeName || r.badgeName
    if (badge)
      lines.push(
        badge +
          (w?.badgeConverted || r.badgeConverted ? '（已折算）' : w?.badgeAlreadyOwned ? '（已拥有）' : ' ×1'),
      )
    if (w?.avatarFrame) lines.push(w.avatarFrame.name + (w.frameAlreadyOwned ? '（已拥有）' : ' ×1'))
    if (w?.code) lines.push((items[w.code] || w.code) + ' ×' + w.quantity)
  }
  return lines.join('\n') || '已领取奖品'
}
export function isLucky(d: Details, r: Claim) {
  return d.rewardMode === combined || r.reward?.type === combined ? r.isLucky === true : d.luckySlot === r.slot
}
export function blockReason(p: Packet) {
  if (p.mine.length && !confirmed(p.mine[0], undefined, p.rewardMode)) return '到账确认中'
  if (p.mine.length >= p.perUser) return '已领取'
  if (p.status !== 'ACTIVE') return states[p.status] || '暂不可领取'
  if (p.remaining === 0) return '已抢光'
  return p.claimPaused ? busyMessage : ''
}
export function mergePage(old: Details, page: Details) {
  if (old.id !== page.id) throw new Error('红包已变化')
  const seen = new Set(old.records.map((r) => r.slot))
  return {
    ...page,
    luckySlot: page.luckySlot ?? old.luckySlot,
    records: [...old.records, ...page.records.filter((r) => !seen.has(r.slot))],
  }
}
export function attemptScope(user: string, p: Packet) {
  return (
    'packet.v1.' +
    [user, p.id, p.mine[0]?.id ?? 'first']
      .map((s) => Array.from(s, (c) => c.codePointAt(0)!.toString(16)).join('-'))
      .join('.')
  )
}
export function claimBody(p: Packet, password: string, requestKey: string) {
  return {
    action: 'CLAIM',
    packetId: p.id,
    password: password.trim(),
    requestKey,
    ...(p.rewardMode === combined ? { protocol: 'COMBINED_RECEIPT_V1', previousReceiptId: p.mine[0]?.id } : {}),
  }
}
