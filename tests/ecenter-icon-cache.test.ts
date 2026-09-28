import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const sheet = readFileSync('src/components/EcenterSheet.tsx', 'utf8')

test('Ecenter icons are bundled symbols and the sheet remains mounted across close and reopen', () => {
  assert.match(sheet, /import \{ SymbolView, type AndroidSymbol, type SFSymbol \} from 'expo-symbols'/)
  assert.match(sheet, /const iconNames: Record<string, \{ ios: string; android: string \}> = \{/)
  assert.match(sheet, /const FeatureIcon = memo\(function FeatureIcon/)
  assert.match(sheet, /<SymbolView name=\{/)
  assert.match(sheet, /\{children\}<EcenterSheet \/>/)
  assert.doesNotMatch(sheet, /isOpen\s*&&\s*<EcenterSheet|<Image[^>]*source=\{\{\s*uri:/)
})

test('authenticated same-user entry refresh retains keyed icon views without a loading replacement', () => {
  assert.match(sheet, /const \[featuresUserId, setFeaturesUserId\] = useState<string \| null>\(null\)/)
  assert.match(sheet, /setFeatures\(await ecenterApi\.list\(\)\)\s*setFeaturesUserId\(user\.id\)/)
  assert.match(sheet, /const showFeatures = status === 'authenticated' && authReady && featuresUserId === user\?\.id && !errorMessage/)
  assert.match(sheet, /\{loading && !showFeatures \? <ActivityIndicator/)
  assert.match(sheet, /\{showFeatures \? chunks\.map\(\(chunk, rowIndex\) => <View key=\{`row-\$\{rowIndex\}`\}/)
  assert.match(sheet, /<EcenterEntry key=\{feature\.featureKey\}/)
  assert.doesNotMatch(sheet, /\{!loading && !errorMessage \? chunks\.map/)
  assert.doesNotMatch(sheet, /const showFeatures = [^\n]*isOpen/)
})

test('cached icons cannot cross auth users and V3 layout remains locked', () => {
  assert.match(sheet, /featuresUserId === user\?\.id/)
  assert.match(sheet, /const ECENTER_MAX_VISIBLE_FRACTION = 0\.75/)
  assert.match(sheet, /gridViewport: \{ flex: 1, minHeight: 0 \}/)
  assert.match(sheet, /gridRow: \{ flexDirection: 'row', alignItems: 'stretch', gap: 8/)
  assert.match(sheet, /entryIcon: \{ width: 36, height: 36/)
  assert.match(sheet, /iconGlyph: \{ width: 32, height: 32/)
})
