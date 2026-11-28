import assert from 'node:assert/strict'
import test from 'node:test'
import { commentMediaUrl, commentParts } from '../src/lib/comment-media'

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
