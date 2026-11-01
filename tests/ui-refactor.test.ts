import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { darkColors, lightColors } from '../src/theme/colors'
import { createMasonryBands, splitMasonryColumns } from '../src/lib/masonry'

test('masonry placement is stable and preserves every source item exactly once', () => {
  const posts = [
    { id: 'image-tall', height: 320 },
    { id: 'text-short', height: 120 },
    { id: 'image-wide', height: 190 },
    { id: 'text-long', height: 240 },
    { id: 'image-small', height: 160 },
  ]
  const first = splitMasonryColumns(posts, (post) => post.height)
  const second = splitMasonryColumns(posts, (post) => post.height)
  assert.deepEqual(first, second)
  assert.deepEqual([...first[0], ...first[1]].map((post) => post.id).sort(), posts.map((post) => post.id).sort())
  assert.ok(Math.abs(first[0].reduce((sum, post) => sum + post.height, 0) - first[1].reduce((sum, post) => sum + post.height, 0)) < 321)
})

test('virtualized masonry bands preserve stable IDs and let the short column continue independently', () => {
  const posts = Array.from({ length: 17 }, (_, index) => ({ id: `post-${index}`, height: 90 + (index * 71) % 430 }))
  const columns = splitMasonryColumns(posts, (post) => post.height)
  const bands = createMasonryBands(columns, (post) => post.height, (post) => post.id, 620)
  const bandIds = bands.flatMap((band) => band.placements.map((placement) => placement.item.id))

  assert.ok(bands.length > 1)
  assert.equal(new Set(bandIds).size, posts.length)
  assert.deepEqual([...bandIds].sort(), posts.map((post) => post.id).sort())
  assert.deepEqual(bands, createMasonryBands(columns, (post) => post.height, (post) => post.id, 620))

  const sample = [{ id: 'short-a', height: 80 }, { id: 'short-b', height: 90 }, { id: 'tall', height: 470 }, { id: 'short-c', height: 70 }]
  const sampleBands = createMasonryBands([[sample[0], sample[1], sample[3]], [sample[2]]], (post) => post.height, (post) => post.id, 200, 10)
  const absoluteTop = (id: string) => sampleBands.flatMap((band) => band.placements.map((placement) => ({ id: placement.key, top: band.index * 200 + placement.top }))).find((placement) => placement.id === id)?.top
  assert.equal(absoluteTop('short-c'), 190)
  assert.ok(absoluteTop('short-c')! < absoluteTop('tall')! + 470)
})

test('light theme uses clean neutral white surfaces and retains explicit dark mode colors', () => {
  assert.equal(lightColors.background, '#FFFFFF')
  assert.equal(lightColors.surface, '#FFFFFF')
  assert.equal(lightColors.surfaceMuted, '#F7F7F7')
  assert.equal(lightColors.text, '#171717')
  assert.equal(lightColors.textMuted, '#737373')
  assert.equal(lightColors.border, '#E5E7EB')
  assert.equal(darkColors.background, '#121212')
  assert.notEqual(lightColors.background, darkColors.background)
})

test('plaza keeps its existing API, refresh/pagination behavior, and navigation targets', () => {
  const plaza = readFileSync(resolve('app', '(tabs)', 'index.tsx'), 'utf8')
  const feedPage = readFileSync(resolve('src', 'components', 'PlazaPrimaryFeedPage.tsx'), 'utf8')
  const plazaHeader = readFileSync(resolve('src', 'components', 'PlazaPrimaryHeader.tsx'), 'utf8')
  const feed = readFileSync(resolve('src', 'components', 'PlazaMasonryFeed.tsx'), 'utf8')
  const card = readFileSync(resolve('src', 'components', 'PlazaMasonryCard.tsx'), 'utf8')
  assert.match(feedPage, /forumApi\.discover\(/)
  assert.match(feedPage, /limit:\s*12/)
  assert.match(plaza, /horizontal\s+pagingEnabled/)
  assert.match(feed, /refreshControl=/)
  assert.match(feed, /onEndReached=/)
  assert.match(feed, /keyExtractor=\{keyExtractor\}/)
  assert.match(feed, /post\.id/)
  assert.match(card, /profileRouteForUid\(post\.author\.uid\)/)
  assert.match(plazaHeader, /router\.push\('\/search'\)/)
  for (const routeFile of ['app/checkin.tsx', 'app/entertainment/index.tsx', 'app/create-post.tsx', 'app/post/[postId].tsx']) {
    assert.ok(readFileSync(resolve(routeFile), 'utf8').length > 0, `existing route remains available: ${routeFile}`)
  }
})
