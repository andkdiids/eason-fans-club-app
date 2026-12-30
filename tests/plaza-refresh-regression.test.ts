import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { mergeRefreshedPlazaPosts, findMasonryScrollAnchor, resolveMasonryScrollAnchorOffset } from '../src/lib/plaza-refresh'

const root = process.cwd()

test('refresh prepends new posts, updates loaded records in place, and deduplicates page overlaps', () => {
  const current = [{ id: 'old-1', title: 'before' }, { id: 'old-2', title: 'second' }, { id: 'page-2', title: 'older page' }]
  const refreshed = [{ id: 'new-1', title: 'new' }, { id: 'old-1', title: 'updated' }, { id: 'new-1', title: 'duplicate' }]

  assert.deepEqual(mergeRefreshedPlazaPosts(current, refreshed), [
    { id: 'new-1', title: 'new' },
    { id: 'old-1', title: 'updated' },
    { id: 'old-2', title: 'second' },
    { id: 'page-2', title: 'older page' },
  ])
})

test('refresh keeps a visible masonry card anchored when new leading bands are inserted', () => {
  const before = [
    { height: 720, placements: [{ item: { id: 'visible' }, top: 638, height: 240 }] },
    { height: 720, placements: [{ item: { id: 'below' }, top: 20, height: 180 }] },
  ]
  const anchor = findMasonryScrollAnchor(before, 760, (item) => item.id)
  assert.deepEqual(anchor, { postId: 'visible', viewportY: -122 })

  const after = [
    { height: 720, placements: [{ item: { id: 'new' }, top: 12, height: 200 }] },
    { height: 720, placements: [{ item: { id: 'visible' }, top: 638, height: 240 }] },
    { height: 720, placements: [{ item: { id: 'below' }, top: 20, height: 180 }] },
  ]
  assert.equal(resolveMasonryScrollAnchorOffset(after, anchor!, (item) => item.id), 1480)
})

test('failed and repeated refreshes leave the current feed intact and do not reset pagination', () => {
  const source = readFileSync(path.join(root, 'src/components/PlazaPrimaryFeedPage.tsx'), 'utf8')
  assert.match(source, /if \(sequence !== requestSequence\.current\) return/)
  assert.match(source, /kind === 'refresh' && refreshInFlight\.current\) return/)
  assert.match(source, /kind === 'more' && \(paginationInFlight\.current \|\| refreshInFlight\.current \|\| \(mode === 'friends' \? friendPage >= friendTotalPages : !hasMore\)\)\) return/)
  assert.match(source, /kind !== 'refresh' \|\| posts\.length === 0/)
  assert.match(source, /catch \(error\)[\s\S]*?setErrorMessage\(requestUnauthorized \? fallback : getUserFacingErrorMessage\(error, fallback\)\)/)
  assert.match(source, /kind === 'refresh'[\s\S]*?refreshPlazaPinnedPosts\(current, nextPosts, response\.hasMore\)/)
  const catchBody = source.split('} catch (error) {')[1]?.split('} finally {')[0] ?? ''
  assert.ok(catchBody, 'feed load should keep a dedicated failure path')
  assert.doesNotMatch(catchBody, /setPosts|setFriends/, 'failed refresh must preserve loaded feed items')
  assert.match(source, /postFeedRef\.current\?\.preserveVisiblePosition\(\)/)
})

test('refresh and pagination remain separate; list refresh does not remount by a transient key', () => {
  const screen = readFileSync(path.join(root, 'app/(tabs)/index.tsx'), 'utf8')
  const page = readFileSync(path.join(root, 'src/components/PlazaPrimaryFeedPage.tsx'), 'utf8')
  const feed = readFileSync(path.join(root, 'src/components/PlazaMasonryFeed.tsx'), 'utf8')
  assert.match(screen, /<PlazaPrimaryFeedPage[\s\S]*?mode=\{mode\}/)
  assert.match(page, /cursor: reset \? null : cursor/)
  assert.match(page, /feedSeed: reset \? null : feedSeed/)
  assert.match(page, /if \(kind !== 'refresh' \|\| posts\.length === 0\) \{\s*setCursor\(response\.nextCursor\)/)
  assert.doesNotMatch(screen, /<PlazaPrimaryFeedPage\s+key=/)
  assert.match(feed, /\[collapseTarget, feedKey, secondaryProgress\]/)
  assert.match(feed, /keyExtractor=\{keyExtractor\}/)
  assert.match(feed, /onContentSizeChange=\{restoreVisiblePosition\}/)
})
