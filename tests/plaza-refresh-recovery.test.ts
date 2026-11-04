import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { appendUniquePlazaPosts, findMasonryScrollAnchor, mergeRefreshedPlazaPosts, resolveMasonryScrollAnchorOffset } from '../src/lib/plaza-refresh'

test('refresh preserves paginated items and merges new and updated posts without duplicates', () => {
  assert.deepEqual(mergeRefreshedPlazaPosts(
    [{ id: 'a', value: 1 }, { id: 'page2', value: 2 }],
    [{ id: 'new', value: 3 }, { id: 'a', value: 4 }, { id: 'new', value: 3 }],
  ), [{ id: 'new', value: 3 }, { id: 'a', value: 4 }, { id: 'page2', value: 2 }])
})

test('pagination discards duplicate IDs both against the old page and inside a new page', () => {
  assert.deepEqual(appendUniquePlazaPosts([{ id: 'a' }], [{ id: 'a' }, { id: 'b' }, { id: 'b' }]), [{ id: 'a' }, { id: 'b' }])
})

test('refresh anchors the visible post after earlier bands are inserted', () => {
  const before = [{ height: 720, placements: [{ item: { id: 'visible' }, top: 638, height: 240 }] }]
  const anchor = findMasonryScrollAnchor(before, 700, (post) => post.id)
  assert.deepEqual(anchor, { postId: 'visible', viewportY: -62 })
  const after = [{ height: 720, placements: [] }, ...before]
  assert.equal(resolveMasonryScrollAnchorOffset(after, anchor!, (post) => post.id), 1420)
})

test('page refresh preserves pagination, prevents competing requests and retains authenticated friends', () => {
  const page = readFileSync('src/components/PlazaPrimaryFeedPage.tsx', 'utf8')
  const feed = readFileSync('src/components/PlazaMasonryFeed.tsx', 'utf8')
  assert.match(page, /kind === 'refresh' && refreshInFlight\.current/)
  assert.match(page, /paginationInFlight\.current \|\| refreshInFlight\.current/)
  assert.match(page, /kind !== 'refresh' \|\| posts\.length === 0/)
  assert.match(page, /mergeRefreshedPlazaPosts\(current, response\.activities\)/)
  assert.match(page, /maintainVisibleContentPosition/)
  assert.doesNotMatch(page, /router\.replace\([^\n]*login/)
  assert.match(feed, /restoredFeedRef\.current === feedKey/)
  assert.match(feed, /resolveMasonryScrollAnchorOffset/)
})
