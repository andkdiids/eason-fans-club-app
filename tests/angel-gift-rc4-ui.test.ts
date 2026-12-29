import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const read = (path: string) => readFileSync(path, 'utf8')

test('draw confirmation is the only entry to new user draws and preserves server request idempotency', () => {
  const screen = read('src/components/AngelGiftScreen.tsx')
  assert.match(screen, /onPress=\{\(\) => void requestDraw\(count\)\}/)
  assert.match(screen, /setDrawConfirmation\(confirmation\)/)
  assert.match(screen, /if \(!confirmation\)\s*\{\s*void submitDraw\(count\)/)
  assert.match(screen, /getAngelGiftDrawConfirmation\(\s*count,\s*campaign\.drawCost,\s*campaign\.collection\.visibleOwnedCount,\s*campaign\.collection\.visibleTotalCount/)
  assert.match(screen, /drawConfirmationBusyLock\.current \|\| drawLock\.current/)
  assert.match(screen, /angelGiftApi\.draw\(\{ campaignId: request\.campaignId, idempotencyKey: request\.idempotencyKey, drawCount: request\.drawCount \}\)/)
  assert.match(screen, /onPress=\{cancelRequestedDraw\}/)
  assert.doesNotMatch(screen, /Alert\.alert/)
})

test('confirmation prompt is one custom safe-area dialog with daily checkbox and no request on cancel', () => {
  const screen = read('src/components/AngelGiftScreen.tsx')
  const confirmation = read('src/lib/angel-gift-draw-confirmation.ts')
  assert.match(screen, /<DrawConfirmationLayer inline=\{inlineCdConfirmation\} onRequestClose=\{cancelRequestedDraw\}/)
  assert.match(screen, /const inlineCdConfirmation=Platform.OS==='android'&&Boolean\(campaign\?\.cdShelf\)/)
  assert.match(screen, /if\(inline\)return <View accessibilityViewIsModal testID="angel-gift-inline-confirmation"/)
  assert.match(screen, /return <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose=\{onRequestClose\}/)
  assert.match(screen, /BackHandler\.addEventListener\('hardwareBackPress',\(\)=>\{onRequestClose\(\);return true\}\)/)
  assert.match(screen, /useSafeAreaInsets\(\)/)
  assert.match(screen, /accessibilityRole="checkbox"/)
  assert.match(screen, /本日不再提醒/)
  assert.match(screen, /setDrawConfirmation\(null\)[\s\S]*void submitDraw\(requested\.count\)/)
  assert.match(screen, /const cancelRequestedDraw = useCallback\(\(\) => \{[\s\S]*setDrawConfirmation\(null\)/)
  assert.match(confirmation, /completedSingle: 'angelGiftSkipCompletedSingleConfirmDate'/)
  assert.match(confirmation, /five: 'angelGiftSkipFiveDrawConfirmDate'/)
  assert.match(confirmation, /ten: 'angelGiftSkipTenDrawConfirmDate'/)
})

test('two account stats remain equal-width and centered; draw controls use the warm neutral palette', () => {
  const screen = read('src/components/AngelGiftScreen.tsx')
  assert.match(screen, /statsRow: \{ flexDirection: 'row'/)
  assert.match(screen, /stat: \{ flex: 1, gap: 3, alignItems: 'center' \}/)
  assert.match(screen, /statValue: \{ fontSize: 18, fontWeight: '700', textAlign: 'center' \}/)
  assert.match(screen, /backgroundColor: drawDisabled\(count\) \? drawPalette\.disabled : pressed \? drawPalette\.pressed : drawPalette\.background/)
  assert.doesNotMatch(screen, /styles\.drawOption,[\s\S]{0,180}theme\.colors\.accent/)
})

test('recycle dialog confirms first in a full-width vertical layout and cancels below', () => {
  const pharmacy = read('src/components/AngelGiftPharmacyScreen.tsx')
  const dialog = pharmacy.slice(pharmacy.indexOf('<View style={styles.dialogActions}>'), pharmacy.indexOf('</View>', pharmacy.indexOf('<View style={styles.dialogActions}>')))
  assert.ok(dialog.indexOf('确认回收') < dialog.indexOf('取消'))
  assert.match(pharmacy, /dialogActions: \{ flexDirection: 'column'/)
  assert.match(pharmacy, /dialogPrimary: \{ width: '100%'/)
  assert.match(pharmacy, /dialogSecondary: \{ width: '100%'/)
})

test('badge card artwork, rarity, ownership, date, hint, and close control belong to the card transform root', () => {
  const badge = read('src/components/angel-gift/BadgeMaterial.tsx')
  assert.match(badge, /const cardTransform = useAnimatedStyle\(\(\) => \(\{ transform:/)
  assert.match(badge, /<Animated\.View collapsable=\{false\} style=\{\[styles\.cardTransformRoot,[\s\S]*?cardTransform\]\}>[\s\S]*?<CollectorCardSurface[\s\S]*?viewerTitle[\s\S]*?viewerMeta[\s\S]*?gestureHint[\s\S]*?<GestureDetector gesture=\{closeTap\}>[\s\S]*?关闭勋章详情[\s\S]*?×[\s\S]*?<\/Animated\.View>/)
  assert.doesNotMatch(badge, /rotationLayer|cardRotation|viewerClose/)
})
