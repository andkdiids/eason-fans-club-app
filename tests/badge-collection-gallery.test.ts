import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { badgeGalleryDisplay, canEquipBadge, sortBadgesByObtainedTime } from '../src/lib/badges'
import type { Badge } from '../src/types/badges'

function badge(overrides: Partial<Badge> = {}): Badge {
  return { id: 'id', name: '勋章', imageUrl: 'https://example.test/badge.png', effectType: 'NONE', nicknameEffect: 'NONE', nicknameColor: null, nicknameGradientStart: null, nicknameGradientEnd: null, rarity: 'RARE', description: '介绍', acquisitionDescription: '条件', visibility: 'PUBLIC', grantType: 'AUTO', isWearable: true, isEnabled: true, sortOrder: 0, status: 'NOT_OBTAINED', obtainedAt: null, isEquipped: false, ...overrides }
}

test('collection display keeps owned and public unowned state server authoritative', () => {
  const owned = badge({ status: 'OBTAINED', isEquipped: true, obtainedAt: '2026-11-01T00:00:00Z' })
  const publicUnowned = badge()
  assert.equal(badgeGalleryDisplay(owned).badge.isOwned, true)
  assert.equal(badgeGalleryDisplay(owned).statusLabel, '已获得')
  assert.equal(badgeGalleryDisplay(owned).badge.obtainedAt, owned.obtainedAt)
  assert.equal(badgeGalleryDisplay(publicUnowned).canOpenDetails, true)
  assert.equal(badgeGalleryDisplay(publicUnowned).badge.isOwned, false)
  assert.equal(canEquipBadge(publicUnowned), false)
  assert.equal(canEquipBadge(badge({ status: 'OBTAINED', isGrayed: true })), false)
})

test('unowned hidden badges conceal name, artwork and description', () => {
  const hidden = badge({ status: 'HIDDEN', visibility: 'HIDDEN', name: '秘密', description: '秘密说明' })
  const display = badgeGalleryDisplay(hidden)
  assert.equal(display.badge.name, '未揭晓收藏款')
  assert.equal(display.badge.imageUrl, null)
  assert.equal(display.description, null)
  assert.equal(display.canOpenDetails, false)
})

test('gallery uses same artwork viewer and only requests details after explicit action', () => {
  const gallery = readFileSync('app/badges.tsx', 'utf8')
  const material = readFileSync('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')
  assert.match(gallery, /BadgeGalleryCard/)
  assert.match(gallery, /OwnedBadgeViewer/)
  assert.match(gallery, /onPress=\{\(\) => \{ setSelectedId\(item.id\)/)
  assert.doesNotMatch(gallery, /router\.push\(\{ pathname: '\/badges\/\[badgeId\]'/)
  assert.match(gallery, /selectedDisplay\?\.badge\.isHidden && !selectedDisplay\.badge\.isOwned[\s\S]*?return[\s\S]*?badgesApi\.detail\(selected\.id\)/)
  assert.match(gallery, /selected\.isEquipped \? '取消佩戴' : '佩戴'/)
  assert.match(gallery, /管理佩戴顺序/)
  assert.match(gallery, /detailRequest\.current === request/)
  assert.match(material, /detailsVisible && onDetailsBack \? onDetailsBack : onClose/)
})

test('acquisition-time order uses only obtained real timestamps, keeping hidden and unknown rows stable',()=> {
 const entries=[badge({id:'secret',status:'HIDDEN',obtainedAt:'2027-01-01T00:00:00Z'}),badge({id:'old',status:'OBTAINED',obtainedAt:'2026-11-01T00:00:00Z'}),badge({id:'unknown',status:'OBTAINED',obtainedAt:null}),badge({id:'new',status:'OBTAINED',obtainedAt:'2026-12-01T00:00:00Z'})]
 assert.deepEqual(sortBadgesByObtainedTime(entries).map(x=>x.id),['new','old','secret','unknown'])
 assert.deepEqual(entries.map(x=>x.id),['secret','old','unknown','new'])
})
