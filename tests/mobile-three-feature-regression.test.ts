import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { badgeGalleryDisplay } from '../src/lib/badges'
import { profileMatchesTarget } from '../src/lib/profile-target'
import { profileFromRecord } from '../src/api/phase4'
import type { Badge } from '../src/types/badges'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

function badge(overrides: Partial<Badge> = {}): Badge {
  return {
    id: 'badge-a', name: '天使勋章', imageUrl: 'https://cdn.example.test/badge.png', effectType: 'NONE',
    nicknameEffect: 'NONE', nicknameColor: null, nicknameGradientStart: null, nicknameGradientEnd: null,
    rarity: 'RARE', description: '原有描述', acquisitionDescription: null, visibility: 'PUBLIC',
    grantType: 'AUTO', isWearable: true, isEnabled: true, sortOrder: 0, status: 'NOT_OBTAINED',
    obtainedAt: null, isEquipped: false, ...overrides,
  }
}

test('medal gallery reuses Angel Gift artwork, preserves states, and opens only visible details', () => {
  const publicUnowned = badgeGalleryDisplay(badge())
  assert.equal(publicUnowned.badge.imageUrl, 'https://cdn.example.test/badge.png')
  assert.equal(publicUnowned.badge.isOwned, false)
  assert.equal(publicUnowned.statusLabel, '未获得')
  assert.equal(publicUnowned.description, '原有描述')
  assert.equal(publicUnowned.canOpenDetails, true)

  const owned = badgeGalleryDisplay(badge({ status: 'OBTAINED', obtainedAt: '2026-11-01T00:00:00Z' }))
  assert.equal(owned.badge.isOwned, true)
  assert.equal(owned.canOpenDetails, true)

  const hidden = badgeGalleryDisplay(badge({ name: '???', visibility: 'HIDDEN', status: 'HIDDEN' }))
  assert.equal(hidden.badge.isHidden, true)
  assert.equal(hidden.canOpenDetails, false)

  const component = source('src/components/angel-gift/BadgeMaterial.tsx')
  const museum = source('app/badges.tsx')
  assert.match(museum, /<BadgeGalleryCard/)
  assert.match(museum, /setSelectedId\(item\.id\); setDetailsVisible\(false\)/)
  assert.match(museum, /\{selected && selectedDisplay \? <OwnedBadgeViewer/)
  assert.match(museum, /selected\.isEquipped \? '取消佩戴' : '佩戴'/)
  assert.match(museum, /获取条件 · 详情/)
  assert.match(museum, /collection\.equippedBadges\.length > 1 \? <Pressable[^\n]*setShowOrder/)
  assert.doesNotMatch(museum, /pathname: '\/badges\/\[badgeId\]'/)
  assert.match(component, /allowUnownedPress/)
  assert.match(component, /CollectorCardSurface/)
  assert.match(component, /styles\.galleryPressed/)
  assert.match(component, /hiddenUnowned/)
})

test('profile identity guard rejects another UID, stale route data, and the previous active account', () => {
  const profile = { id: 'account-a', uid: 12 }
  assert.equal(profileMatchesTarget(profile, 12, false, 'account-a'), true)
  assert.equal(profileMatchesTarget(profile, 13, false, 'account-a'), false)
  assert.equal(profileMatchesTarget(profile, 12, true, 'account-b'), false)
  assert.equal(profileMatchesTarget(profile, 12, true, 'account-a'), true)
  assert.equal(profileMatchesTarget(null, 12, false, 'account-a'), false)

  const view = source('src/components/FullProfileV7View.tsx')
  const adapter = source('src/components/FullProfileView.tsx')
  assert.match(view, /profileMatchesTarget\(profile, uid, isSelf, user\?\.id\)/)
  assert.match(view, /const targetKey = profileTargetKey\(uid, user\?\.id, isSelf\)/)
  assert.match(view, /loadedTargetKey === targetKey && profileMatchesTarget/)
  assert.match(view, /setLoadedTargetKey\(targetKey\)/)
  assert.match(view, /!profileMatchesCurrentTarget && profileError/)
  assert.match(adapter, /backgroundUrl: textOrNull\(record\.backgroundUrl\) \|\| textOrNull\(nested\.backgroundUrl\)/)
})

test('custom profile background remains display-only and falls back through the existing hero image handling', () => {
  const phase4 = source('src/types/phase4.ts')
  const hero = source('src/components/FullProfileView.tsx')
  assert.match(phase4, /backgroundUrl\?: string \| null/)
  assert.match(hero, /resolveMediaUrl\(profile\.backgroundUrl\)/)
  assert.match(hero, /setBackgroundFailed\(false\), \[profile\.backgroundUrl\]/)
  assert.match(hero, /backgroundFailed \? null/)
  assert.equal(profileFromRecord({ id: 'user-b', uid: 22, nickname: '用户 B', profile: { backgroundUrl: 'https://cdn.example.test/user-b.jpg' } }).backgroundUrl, 'https://cdn.example.test/user-b.jpg')
  assert.equal(profileFromRecord({ id: 'user-a', uid: 21, nickname: '用户 A', profile: { backgroundUrl: 'https://cdn.example.test/user-a.jpg' } }).backgroundUrl, 'https://cdn.example.test/user-a.jpg')
})

test('the Android release keeps its application identity and consistent package metadata', () => {
  const app = JSON.parse(source('app.json')) as { expo: { version: string; android: { package: string; versionCode: number } } }
  const packageMetadata = JSON.parse(source('package.json')) as { version: string }
  const lockMetadata = JSON.parse(source('package-lock.json')) as { version: string; packages: { '': { version: string } } }
  assert.match(app.expo.version, /^1\.0\.0-beta\.[1-9][0-9]*$/)
  assert.ok(Number.isSafeInteger(app.expo.android.versionCode) && app.expo.android.versionCode >= 54)
  assert.equal(app.expo.android.package, 'fans.ecfc.app')
  assert.equal(packageMetadata.version, app.expo.version)
  assert.equal(lockMetadata.version, app.expo.version)
  assert.equal(lockMetadata.packages[''].version, app.expo.version)
})
