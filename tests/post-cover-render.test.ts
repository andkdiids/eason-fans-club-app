import assert from 'node:assert/strict'
import test from 'node:test'
import { ordinaryPostVideoUrl, postMediaCover, protectedPostCover, scopedPostCoverSource, staticPostCover } from '../src/lib/post-cover'
import { profileTileFromPost } from '../src/lib/profile-view-model'

const id = 'f60d70fc-46b2-4a43-a609-cf0b347601ea'
const other = 'f60d70fc-46b2-4a43-a609-cf0b347601eb'
const video = '/api/media/post-video/' + id + '/cover'
const live = '/api/media/live-photo/' + id + '/cover'

test('worker-produced IMAGE cover is still a video tile, no raw video resource used', () => {
  const tile = profileTileFromPost('post', { media: [{ type: 'IMAGE', url: video, thumbnail: '/wrong-low-res.jpg' }] })
  assert.equal(tile?.isVideo, true)
  assert.equal(tile?.uri, video)
  assert.deepEqual(postMediaCover({ type: 'VIDEO', url: '/original.mov', thumbnail: '/chosen.webp' }).candidates, ['/chosen.webp'])
  assert.equal(profileTileFromPost('none', { media: [{ type: 'VIDEO', url: '/original.MP4' }] }), null)
})

test('Live Photo original remains first; wrong linked protected asset and local resources are denied', () => {
  assert.deepEqual(postMediaCover({ type: 'LIVE_PHOTO', url: live, thumbnail: '/api/media/live-photo/' + other + '/cover' }).candidates, [live])
  assert.deepEqual(postMediaCover({ type: 'LIVE_PHOTO', url: '/original.jpg', thumbnail: '/derived.webp' }).candidates, ['/original.jpg', '/derived.webp'])
  for (const x of ['blob:foo', 'file:/tmp/cover.jpg', 'content://device', '/foo%2Emp4', '/api/media/live-photo/' + id + '/video', 'https://attacker.test' + video, video + '?redirect=https://attacker.test']) {
    assert.equal(staticPostCover(x), null, x)
  }
})

test('only the exact first-party cover receives native auth; scope differs on account switch', () => {
  assert.equal(protectedPostCover('https://www.ecfc.fans' + video, 'https://ecfc.fans')?.url, 'https://ecfc.fans' + video)
  assert.equal(protectedPostCover('https://attacker.test' + video, 'https://ecfc.fans'), null)
  const a = scopedPostCoverSource(video, 3, 'fixture-A', { 'X-Client': 'native' }, 'test-scope')
  const b = scopedPostCoverSource(video, 4, 'fixture-B', { 'X-Client': 'native' }, 'test-scope')
  assert.ok(a && b && a.uri !== b.uri)
  assert.equal(new URL(a.uri).searchParams.get('ecfcNativeCoverScope'), 'test-scope-3')
  assert.equal(a.headers?.Authorization, 'Bearer fixture-A')
  assert.equal(b.headers?.Authorization, 'Bearer fixture-B')
  assert.doesNotMatch(a.uri, /fixture-A/)
  assert.deepEqual(scopedPostCoverSource('https://example.test/public.jpg', 4, 'fixture-B', {'X-Client':'native'}), {uri:'https://example.test/public.jpg'})
  assert.equal(scopedPostCoverSource('https://attacker.test' + video, 4, 'fixture-B', {}), null)
})


test('ordinary video derives the protected source exclusively from its first-party UUID cover',()=>{assert.equal(ordinaryPostVideoUrl(video,'https://ecfc.fans'),'https://ecfc.fans/api/media/post-video/'+id+'/video');assert.equal(ordinaryPostVideoUrl('https://attacker.test'+video,'https://ecfc.fans'),null);assert.equal(ordinaryPostVideoUrl(live,'https://ecfc.fans'),null);assert.equal(ordinaryPostVideoUrl('/api/media/post-video/y123456789/cover','https://ecfc.fans'),null)})
