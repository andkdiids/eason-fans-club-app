import assert from 'node:assert/strict'
import test from 'node:test'
import { livePhotoId, livePhotoMarker, livePhotoUrl } from '../src/lib/live-media'

test('only controlled same-origin media paths and valid markers resolve to live assets', () => {
  const id = 'asset_12345678'
  assert.equal(livePhotoId(`[[live-photo:${id}]]`, 'https://ecfc.fans'), id)
  assert.equal(livePhotoId(`/api/media/live-photo/${id}/cover`, 'https://ecfc.fans'), id)
  assert.equal(livePhotoId(`https://www.ecfc.fans/api/media/live-photo/${id}/video`, 'https://ecfc.fans'), id)
  assert.equal(livePhotoId(`https://attacker.test/api/media/live-photo/${id}/video`, 'https://ecfc.fans'), null)
  assert.equal(livePhotoId(`https://ecfc.fans/api/media/live-photo/${id}/video?redirect=https://attacker.test`, 'https://ecfc.fans'), null)
  assert.equal(livePhotoId('[[live-photo:../../secret]]', 'https://ecfc.fans'), null)
  assert.equal(livePhotoUrl(id, 'video', 'https://ecfc.fans'), `https://ecfc.fans/api/media/live-photo/${id}/video`)
  assert.equal(livePhotoMarker(id), `[[live-photo:${id}]]`)
  assert.throws(() => livePhotoMarker('bad/id'))
})
