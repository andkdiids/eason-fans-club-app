import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (...parts: string[]) => readFileSync(parts.join('/'), 'utf8')

test('Plaza masonry keeps the canonical post title after the preview and estimates topic activity height', () => {
  const card = read('src', 'components', 'PlazaMasonryCard.tsx')
  const feed = read('src', 'components', 'PlazaMasonryFeed.tsx')

  assert.match(card, /const textCopy = plazaTextCardCopy\(post\)/)
  assert.match(card, /\{textCopy\.title \|\| pinLabel \? <Pressable/)
  assert.match(card, /\{textCopy\.title\}/)
  assert.doesNotMatch(card, /post\.board\?\.name|styles\.board/)
  assert.match(feed, /const topicActivityHeight = post\.activity\?\.type === 'TOPIC_ACTIVITY' \? 45 : 0/)
  assert.match(feed, /mediaHeight \+ topicActivityHeight \+ \(titleLines \? 14 \+ titleLines \* 22 : 0\) \+ 47/)
})

test('Plaza primary actions keep full touch slots and centered, optically aligned glyphs', () => {
  const header = read('src', 'components', 'PlazaPrimaryHeader.tsx')

  assert.equal([...header.matchAll(/size=\{23\}/g)].length, 2)
  assert.match(header, /actionSlot: \{ width: 48, height: 48/)
  assert.match(header, /actionGlyph: \{ width: 28, height: 28[\s\S]*translateY: 1/)
  assert.match(header, /testID="plaza-menu-button"[\s\S]*actionGlyph/)
  assert.match(header, /setDrawerVisible\(true\)/)
  assert.match(header, /testID="plaza-search-button"[\s\S]*actionGlyph/)
  assert.ok(header.includes("router.push('/search')"))
})
