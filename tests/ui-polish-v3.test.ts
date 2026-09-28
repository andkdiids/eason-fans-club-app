import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const profile = readFileSync('src/components/FullProfileView.tsx', 'utf8')
const center = readFileSync('src/components/EcenterSheet.tsx', 'utf8')

test('Profile V3 raises only the identity text group without shifting avatar, bio, or inner rhythm', () => {
  assert.match(profile, /testID="profile-identity-text"/)
  assert.match(profile, /identityTextLowered: \{ transform: \[\{ translateY: 6 \}\] \}/)
  assert.match(profile, /identityRow: \{ flexDirection: 'row', alignItems: 'center', gap: 12, transform: \[\{ translateY: 10 \}\] \}/)
  assert.match(profile, /avatarFrame: \{ width: 64, height: 64/)
  assert.match(profile, /identityUid: \{ marginTop: 2, fontSize: 13, lineHeight: 16/)
  assert.match(profile, /identityIp: \{ marginTop: 2, fontSize: 12, lineHeight: 15/)
  assert.match(profile, /heroMetrics: \{[^}]*marginTop: 0/)
  assert.match(profile, /heroBio: \{ marginTop: 14[^}]*transform: \[\{ translateY: 4 \}\]/)
})

test('Ecenter sheet opens at a capped 75% usable height with fixed header and scrolling grid', () => {
  assert.match(center, /const ECENTER_MAX_VISIBLE_FRACTION = 0\.75/)
  assert.match(center, /const usableHeight = Math\.max\(1, height - insets\.top - insets\.bottom - theme\.spacing\.tabContentHeight\)/)
  assert.match(center, /const availableHeight = usableHeight \* ECENTER_MAX_VISIBLE_FRACTION/)
  assert.match(center, /const sheetTop = insets\.top \+ Math\.max\(1, height - insets\.top - insets\.bottom - theme\.spacing\.tabContentHeight\) - availableHeight/)
  assert.match(center, /setSnap\('full'\)/)
  assert.match(center, /translationY\.value = reduceMotion \? withTiming\(0/)
  assert.match(center, /style=\{\[styles\.sheet, \{ top: sheetTop, bottom: insets\.bottom \+ theme\.spacing\.tabContentHeight/)
  const sheetMarkup = center.slice(center.indexOf('testID="e-center-sheet"'), center.indexOf('</Animated.ScrollView>'))
  assert.ok(sheetMarkup.indexOf('styles.header') < sheetMarkup.indexOf('<Animated.ScrollView'))
  assert.match(sheetMarkup, /style=\{styles\.gridViewport\}/)
  assert.match(sheetMarkup, /scrollEnabled=\{snap === 'full'\}/)
  assert.match(center, /gridViewport: \{ flex: 1, minHeight: 0 \}/)
})

test('Ecenter uses equal three-column items and one centered symbol frame without per-icon offsets', () => {
  assert.match(center, /index \+= 3/)
  assert.match(center, /gridRow: \{ flexDirection: 'row', alignItems: 'stretch', gap: 8/)
  assert.match(center, /entry: \{ flex: 1, minWidth: 0/)
  assert.match(center, /gridSpacer: \{ flex: 1, minWidth: 0 \}/)
  assert.match(center, /entryIcon: \{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', alignSelf: 'center'/)
  assert.match(center, /iconGlyph: \{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' \}/)
  assert.match(center, /<SymbolView[^>]*size=\{26\} style=\{styles\.iconGlyph\}/)
  assert.doesNotMatch(center, /iconGlyph: \{[^}]*marginLeft|iconGlyph: \{[^}]*translateX|entryIcon: \{[^}]*marginLeft|entryIcon: \{[^}]*translateX/)
  assert.match(center, /entryLabel: \{ width: '100%', height: 35,[^}]*textAlign: 'center'/)
})

test('Ecenter availability, disabled tap, and administrator routing remain as accepted', () => {
  assert.match(center, /feature\.isEnabled !== false && !feature\.hidden && \(Boolean\(getEcenterRoute\(feature\)\) \|\| adminEntry\)/)
  assert.match(center, /const iconColor = enabled \? theme\.colors\.accent : theme\.colors\.textMuted/)
  assert.match(center, /Alert\.alert\('暂未开放'\)/)
  assert.match(center, /feature\.featureKey === 'ADMIN' && feature\.requiresAdmin === true/)
  assert.match(center, /router\.push\('\/admin'\)/)
  assert.doesNotMatch(center, /WebBrowser\.openBrowserAsync/)
})
