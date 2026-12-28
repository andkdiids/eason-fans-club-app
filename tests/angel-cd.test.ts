import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDiscGesture, discInDeck, motionAsset, parseClip, parseShelf } from '../src/lib/angel-cd'

const preview = {
  clipId: 'a',
  revision: 'b',
  streamPath: '/api/angel-gift/cd-preview/a/audio?revision=b',
  songId: 'c',
  title: 'A',
  artist: 'B',
  durationMs: 60000,
  expiresAtMs: 100,
}
test('accept only server-issued revision scoped preview and no more than 60s', () => {
  assert.equal(parseClip({ ok: true, preview }, 1)?.durationMs, 60000)
  for (const change of [
    { streamPath: 'https://example.com/audio' },
    { clipId: '../a' },
    { revision: 'v2' },
    { expiresAtMs: 1 },
    { durationMs: 60001 },
    { durationMs: -1 },
    { durationMs: 1.5 },
    { artist: null },
    { songId: '' },
  ]) {
    assert.equal(parseClip({ ok: true, preview: { ...preview, ...change } }, 1), null)
  }
  assert.equal(parseClip({ ok: false, preview }, 1), null)
})
test('keep the server order on equal sleeve order, ownership, exact GIF, separate cabinet', () => {
  assert.equal(parseShelf({}), undefined)
  const award = {
    id: 'd',
    title: 'D',
    type: 'BADGE',
    owned: false,
    image: '/d.gif',
    audioAvailable: true,
    sleeve: { order: 2 },
  }
  const shelf = parseShelf({
    cdShelf: { prizes: [award, null, { ...award, id: 'b', sleeve: { order: 1 } }, { ...award, id: 'c' }] },
    cdCabinet: [{ ...award, id: 'a', owned: true, playbackPrizeId: 'd' }],
  })!
  assert.deepEqual(
    shelf.prizes.map((d) => d.id),
    ['b', 'd', 'c'],
  )
  assert.equal(shelf.prizes[1].image, '/d.gif')
  assert.equal(shelf.prizes[1].owned, false)
  assert.equal(shelf.cabinet[0].owned, true)
  assert.equal(shelf.cabinet[0].playbackPrizeId, 'd')
  assert.deepEqual(parseShelf({ cdShelf: { prizes: [] } })?.prizes, [])
})

test('authorize only size-limited official display GIF assets', () => {
  const part = '01234567-1234-1234-1234-0123456789ab'
  const url = 'https://media.ecfc.fans/media/badges/motion/' + part + '/' + part + '/display.gif'
  assert.equal(motionAsset({ url, displayBytes: 6999999 }), url)
  for (const bad of [
    url.replace('media.ecfc.fans', 'third.party'),
    url.replace('display.gif', 'original.gif'),
    url + '?token=x',
    'https://ecfc.fans/a.gif',
  ]) {
    assert.equal(motionAsset({ url: bad, displayBytes: 1 }), undefined)
  }
  assert.equal(motionAsset({ url, displayBytes: 7000000 }), undefined)
})

test('disc requires hold and travel, with no carryover on a new touch', () => {
  const gesture = createDiscGesture()
  for (let i = 0; i < 20; i++) {
    gesture.start(100)
    assert.equal(gesture.active(), false)
    assert.equal(gesture.begin(110, 40, 20), false)
    assert.equal(gesture.begin(360, 2, 0), false)
    assert.equal(gesture.begin(400, 16, 12), true)
    assert.equal(gesture.active(), true)
  }
})
test('a loaded badge vacates both cases even with different prize ids and returns after eject', () => {
  const disc = { id: 'upper', badgeId: 'same', type: 'BADGE', title: 'album' }
  const shelf = parseShelf({
    cdShelf: { prizes: [disc] },
    cdCabinet: [
      { ...disc, id: 'lower' },
      { ...disc, id: 'another', badgeId: 'other' },
    ],
  })!
  assert.equal(discInDeck(shelf.cabinet[0], shelf.prizes[0]), true)
  assert.equal(discInDeck(shelf.prizes[0], shelf.cabinet[0]), true)
  assert.equal(discInDeck(shelf.cabinet[1], shelf.prizes[0]), false)
  assert.equal(discInDeck(shelf.cabinet[0]), false)
})
