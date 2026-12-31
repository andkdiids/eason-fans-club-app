import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { absoluteTabCenterError, expectedTabCenterX, localCenterError } from '../src/lib/tab-bar-geometry'

const read = (path: string) => readFileSync(path, 'utf8')

test('tab cells share full-width Pressable geometry, fixed icon slot, and a separate safe-area inset', () => {
  const bar = read('src/components/AppTabBar.tsx')
  assert.match(bar, /tabButton: \{ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' \}/)
  assert.match(bar, /bar: \{[^\n]*paddingHorizontal: 0/)
  assert.match(bar, /contentArea: \{ width: '100%', left: 0, right: 0, marginHorizontal: 0, paddingHorizontal: 0/)
  assert.match(bar, /<Pressable[\s\S]*onPress=\{activeDoubleAction \? undefined : onSingle\}/)
  assert.match(bar, /centerContainer: \{ flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center'/)
  assert.match(bar, /iconSlot: \{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' \}/)
  assert.match(bar, /ref=\{iconSlotRef\} style=\{styles\.iconSlot\} onLayout=\{\(event\) => onTabLayout\(tab\.route, 'icon', event, iconSlotRef\.current\)\}/)
  assert.match(bar, /avatarFrameRef[\s\S]*avatarVisualRef[\s\S]*<Avatar[^>]*size=\{24\}/)
  assert.match(bar, /height: theme\.spacing\.tabContentHeight/)
  assert.match(bar, /testID="bottom-tab-safe-area" style=\{\{ height: bottomInset \}\}/)
  assert.doesNotMatch(bar, /paddingBottom:\s*bottomInset/)
  assert.match(bar, /onLayout=\{\(event\) => onTabLayout\(tab\.route, 'cell', event, cellRef\.current\)\}/)
  assert.match(bar, /indicatorX\.value = withTiming\(center,/)
  assert.match(bar, /indicatorX\.value - indicatorWidth\.value \/ 2/)
  assert.match(bar, /logQaDiagnostic\('BOTTOM TAB GEOMETRY'/)
  assert.match(bar, /indicator: \{ position: 'absolute'/)
  assert.doesNotMatch(bar, /tabButton: \{[^}]*paddingTop|tabButton: \{[^}]*paddingBottom/)
})

test('five tab centers use the complete measured bar width at common device widths with <=0.5dp error', () => {
  for (const width of [360, 393, 412, 430]) {
    const cellWidth = width / 5
    const bar = { x: 18, width }
    const row = { x: 18, width }
    for (let index = 0; index < 5; index += 1) {
      const cell = { x: index * cellWidth, width: cellWidth }
      assert.ok(Math.abs(row.x + cell.x + cell.width / 2 - (bar.x + width * (index + 0.5) / 5)) <= 0.5)
      assert.ok(absoluteTabCenterError(bar, row, cell, index) < 1e-9)
      assert.ok(Math.abs(cell.x + cell.width / 2 - expectedTabCenterX(width, index)) <= 0.5)
      for (const child of [{ x: 0, width: cellWidth }, { x: cellWidth / 2 - 14, width: 28 }]) assert.equal(localCenterError(cell, child), 0)
    }
  }
  const bar = read('src/components/AppTabBar.tsx')
  assert.match(bar, /bar: \{ left: barFrame\.x, top: barFrame\.y, width: barFrame\.width, height: barFrame\.height/)
  assert.match(bar, /row: \{ left: rowFrame\.x, top: rowFrame\.y, width: rowFrame\.width, height: rowFrame\.height/)
  assert.match(bar, /horizontalPadding: 0/)
  assert.match(bar, /bottomSafeAreaAffectsX: false/)
  assert.match(bar, /deltaAvatarDp/)
  assert.match(bar, /deltaIconVisualDp/)
  assert.match(bar, /iconVisualMeasurement/)
  assert.match(bar, /withinHalfDp:/)
  assert.match(bar, /indicatorRef\.current\?\.measureInWindow/)
  assert.match(bar, /BOTTOM TAB INDICATOR GEOMETRY/)
})

test('only an already-focused Home, Plaza or Active Syndrome tab enters exclusive double-tap arbitration', () => {
  const bar = read('src/components/AppTabBar.tsx')
  assert.doesNotMatch(bar, /directTapGesture/)
  assert.match(bar, /const activeDoubleAction = focused && \(tab\.route === 'home' \|\| tab\.route === 'index' \|\| tab\.route === 'active-syndrome'\)/)
  assert.match(bar, /onPress=\{activeDoubleAction \? undefined : onSingle\}/)
  assert.match(bar, /activeDoubleAction \? Gesture\.Simultaneous\(activeTapGesture, swipeGesture\) : swipeGesture/)
  assert.match(bar, /Gesture\.Exclusive\(doubleTap, singleTap\)/)
  assert.match(bar, /\.maxDelay\(200\)/)
  assert.doesNotMatch(bar, /setTimeout|clickCount|Date\.now\(\)|requireExternalGestureToFail/)
})

test('touch-down press feedback is independent of the delayed active-tab action', () => {
  const bar = read('src/components/AppTabBar.tsx')
  assert.match(bar, /const handlePressIn = useCallback\(\(\) => \{[\s\S]*pressScale\.value = withTiming\(0\.97, \{ duration: 45 \}\)/)
  assert.match(bar, /onPressIn=\{handlePressIn\}/)
  assert.match(bar, /const pressedStyle = useAnimatedStyle\(\(\) => \(\{ transform: \[\{ scale: pressScale\.value \}\] \}\)\)/)
  assert.match(bar, /indicatorY\.value = -2\.5 \* progress/)
  assert.match(bar, /indicatorWidth\.value = 21 \+ 4 \* progress/)
})

test('sheet drag updates only the UI-thread shared position and never snaps at HALF mid-gesture', () => {
  const sheet = read('src/components/EcenterSheet.tsx').replace(/\r\n/g, '\n')
  const update = sheet.match(/\.onUpdate\(\(event\) => \{([\s\S]*?)\n    \}\)\n    \.onEnd/)?.[1]
  assert.ok(update)
  assert.match(update, /translationY\.value = Math\.max\(0, Math\.min\(availableHeight, dragOrigin\.value \+ delta\)\)/)
  assert.doesNotMatch(update, /withSpring|withTiming|scheduleOnRN|setSnap|setState/)
  assert.match(update, /scrollOffset\.value > 1 && event\.translationY > 0/)
  assert.match(sheet, /const onSnapComplete = \(finished: boolean \| undefined\) => \{[\s\S]*if \(!finished\) return[\s\S]*scheduleOnRN\(setSnapFromGesture, targetSnap\)/)
  assert.doesNotMatch(sheet, /measuredHeight|onProviderLayout/)
  assert.match(sheet, /if \(isDragging\.value\) return/)
  assert.match(sheet, /opacity: Math\.max\(0, Math\.min\(0\.42, \(\(availableHeight - translationY\.value\)/)
})
