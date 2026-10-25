import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const sheet = readFileSync('src/components/EcenterSheet.tsx', 'utf8')

test('Ecenter icon-to-label text begins about five dp below the icon while two lines still fit', () => {
  const press = sheet.match(/entryPress: \{([^}]+)\}/)?.[1] || ''
  const label = sheet.match(/entryLabel: \{([^}]+)\}/)?.[1] || ''
  const gap = Number(press.match(/\bgap: (\d+)/)?.[1])
  const pressHeight = Number(press.match(/\bheight: (\d+)/)?.[1])
  const pressPadding = Number(press.match(/\bpaddingVertical: (\d+)/)?.[1])
  const iconHeight = Number(sheet.match(/entryIcon: \{[^}]*\bheight: (\d+)/)?.[1])
  const height = Number(label.match(/\bheight: (\d+)/)?.[1])
  const paddingTop = Number(label.match(/\bpaddingTop: (\d+)/)?.[1])
  const lineHeight = Number(label.match(/\blineHeight: (\d+)/)?.[1])
  assert.equal(gap + paddingTop, 4)
  assert.ok(height - paddingTop >= lineHeight * 2)
  assert.ok(iconHeight + gap + height <= pressHeight - pressPadding * 2)
  assert.match(label, /textAlign: 'center'/)
  assert.match(label, /textAlignVertical: 'top'/)
  assert.match(sheet, /numberOfLines=\{2\} ellipsizeMode="tail">\{feature\.label\}/)
})

test('icon boxes, rows, equal columns, cache, and disabled/admin rules stay unchanged', () => {
  assert.match(sheet, /entryPress: \{ height: 78, paddingVertical: 3, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', gap: 1/)
  assert.match(sheet, /entryIcon: \{ width: 36, height: 36/)
  assert.match(sheet, /iconGlyph: \{ width: 32, height: 32/)
  assert.match(sheet, /gridRow: \{ flexDirection: 'row', alignItems: 'stretch', gap: 8, marginBottom: 2 \}/)
  assert.match(sheet, /entry: \{ flex: 1, minWidth: 0/)
  assert.match(sheet, /const FeatureIcon = memo\(function FeatureIcon/)
  assert.match(sheet, /\{showFeatures \? chunks\.map/)
  assert.match(sheet, /const iconColor = enabled \? theme\.colors\.accent : theme\.colors\.textMuted/)
  assert.match(sheet, /feature\.featureKey === 'ADMIN' && feature\.requiresAdmin === true/)
})
