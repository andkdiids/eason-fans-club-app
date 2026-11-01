import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { getConcertRowTourName } from '../src/lib/easmusic-concert-row'

test('tour detail concert rows use the parent tour name when the endpoint omits nested tour', () => {
  assert.equal(getConcertRowTourName(undefined, '巡演名称'), '巡演名称')
})

test('concert rows safely render nested tour names and missing tour metadata', () => {
  assert.equal(getConcertRowTourName({ name: '演出巡演' }), '演出巡演')
  assert.equal(getConcertRowTourName(undefined), null)
  assert.equal(getConcertRowTourName({ name: '  ' }), null)
})

test('EasMusicTourScreen passes its loaded tour name into concert rows', () => {
  const source = readFileSync('src/features/easmusic/screens.tsx', 'utf8')
  assert.match(source, /const displayTourName = getConcertRowTourName\(concert\.tour, tourName\)/)
  assert.match(source, /<ConcertRow key=\{concert\.id\} concert=\{concert\} tourName=\{data\.tour\.name\}/)
  assert.doesNotMatch(source, /\{concert\.tour\.name\}/)
})

test('concert detail crashes are prevented when API records omit nested tour metadata', () => {
  const source = readFileSync('src/features/easmusic/screens.tsx', 'utf8')
  assert.match(source, /getConcertRowTourName\(concert\.tour, tourName\)/)
  assert.match(source, /\{displayTourName\}\{displayTourName && concert\.venue/)
  assert.doesNotMatch(source, /concert\.tour\.name/)
  assert.match(source, /getConcertRowTourName\(item\.tour\) \? <Text style=\{styles\.rowMeta\}>\{getConcertRowTourName\(item\.tour\)\}/)
  assert.doesNotMatch(source, /item\.tour\.name/)
})
