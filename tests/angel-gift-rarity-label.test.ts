import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { ANGEL_GIFT_RARITY_ORDER, BADGE_RARITY_LABELS, getBadgeRarityLabel } from '../src/lib/angel-gift-material'

test('all server-backed rarity enums have one Chinese UI label without changing the enum values', () => {
  assert.deepEqual(ANGEL_GIFT_RARITY_ORDER, ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'LIMITED'])
  assert.deepEqual(BADGE_RARITY_LABELS, {
    COMMON: '普通',
    RARE: '稀有',
    EPIC: '史诗',
    LEGENDARY: '传说',
    LIMITED: '限定',
  })
  for (const rarity of ANGEL_GIFT_RARITY_ORDER) assert.equal(getBadgeRarityLabel(rarity), BADGE_RARITY_LABELS[rarity])
  assert.equal(getBadgeRarityLabel('UNRECOGNIZED_SERVER_VALUE'), '特殊')
  assert.equal(getBadgeRarityLabel(null), '特殊')
})

test('Angel Gift visible rarity strings use the shared Chinese label helper', () => {
  const files = [
    'src/components/angel-gift/BadgeMaterial.tsx',
    'src/components/angel-gift/AngelGiftBatchReveal.tsx',
    'src/components/BadgeCard.tsx',
    'app/badges/[badgeId].tsx',
    'app/angel-gift/reveal-preview.tsx',
  ]
  for (const file of files) {
    const source = readFileSync(file, 'utf8')
    assert.match(source, /getBadgeRarityLabel/, file)
  }
  const material = readFileSync(files[0], 'utf8')
  assert.doesNotMatch(material, /<Text[^>]*>\s*\{badge\.rarity\}/)
  assert.match(material, /\{rarityLabel\} · 已拥有/)
  const batch = readFileSync(files[1], 'utf8')
  assert.doesNotMatch(batch, /\{draw\.badge\.rarity\}/)
})
