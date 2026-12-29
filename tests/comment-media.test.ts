import assert from 'node:assert/strict'
import test from 'node:test'
import { commentMediaUrl, commentParts, commentPreviewCandidates, commentPreviewSize } from '../src/lib/comment-media'

test('Web reply markers preserve mixed text and normalize each public image in order', () => {
  assert.deepEqual(commentParts(' 你好\n[[content-image:/cos/comments/a.webp]]\n中间\n[[content-image:https://media.ecfc.fans/media/comments/b.png]]\n末尾 '), [
    { type: 'text', value: ' 你好' },
    { type: 'image', value: 'https://media.ecfc.fans/media/comments/a.webp' },
    { type: 'text', value: '\n中间' },
    { type: 'image', value: 'https://media.ecfc.fans/media/comments/b.png' },
    { type: 'text', value: '\n末尾 ' },
  ])
  assert.deepEqual(commentParts('普通评论 ⭐ https://example.com/a.png [[other:literal]]'), [
    { type: 'text', value: '普通评论 ⭐ https://example.com/a.png [[other:literal]]' },
  ])
})

test('reply sticker URLs preserve public GIFs and only request authorized media', () => {
  assert.equal(commentMediaUrl('https://ecfc-1306412725.cos.ap-guangzhou.myqcloud.com/stickers/a.gif'), 'https://media.ecfc.fans/media/stickers/a.gif')
  for (const value of ['data:image/png,abc', 'file:///tmp/a', 'https://evil.example/test.png', '//media.ecfc.fans/media/a', 'https://u@media.ecfc.fans/media/a', '/cos/../api/secret', '/uploads/profile/private.png', 'https://media.ecfc.fans/media-evil/a']) {
    assert.equal(commentMediaUrl(value), null, value)
  }
  assert.deepEqual(commentParts('前[[content-image:javascript:alert(1)]]后'), [
    { type: 'text', value: '前' }, { type: 'text', value: '后' },
  ])
})

test('known Web upload family previews use the bounded variant and retain the original; GIF and signed URLs remain exact', () => {
  const full = 'https://media.ecfc.fans/media/content/uid/family/source.webp'
  assert.deepEqual(commentPreviewCandidates(full), [full.replace('source.webp', 'thumb-md.webp'), full])
  for (const uri of [full+'?signature=token', 'https://media.ecfc.fans/media/content/uid/family/motion-original.gif', 'https://media.ecfc.fans/media/stickers/a.webp']) {
    assert.deepEqual(commentPreviewCandidates(uri), [uri])
  }
  assert.equal(commentMediaUrl('https://www.ecfc.fans/cos/content/u/a.gif'), 'https://media.ecfc.fans/media/content/u/a.gif')
  assert.deepEqual(commentPreviewCandidates('https://evil.example/media/content/u/f/source.webp'), [])
})
test('comment previews preserve ratio without enlarging or exceeding compact bounds', () => {
  assert.deepEqual(commentPreviewSize(320, false, {width: 3000, height: 1500}), {width:152,height:76})
  assert.deepEqual(commentPreviewSize(320, false, {width: 1000, height: 3000}), {width:44,height:132})
  assert.deepEqual(commentPreviewSize(50, false, {width: 1000, height: 1000}), {width:50,height:50})
  assert.deepEqual(commentPreviewSize(320, true, {width:1000,height:1000}), {width:64,height:64})
  assert.deepEqual(commentPreviewSize(320, false, {width:20,height:30}), {width:20,height:30})
})
