import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldPersistPostDraft } from '../src/lib/post-draft'

test('does not persist an empty new-post draft', () => {
  assert.equal(shouldPersistPostDraft({ title: '  ', content: '\n\t', imageUrls: [] }), false)
})

test('persists a draft when it contains a title, body, or uploaded image', () => {
  assert.equal(shouldPersistPostDraft({ title: '一则标题', content: '', imageUrls: [] }), true)
  assert.equal(shouldPersistPostDraft({ title: '', content: '正文内容', imageUrls: [] }), true)
  assert.equal(shouldPersistPostDraft({ title: '', content: '', imageUrls: ['https://cdn.example/image.webp'] }), true)
})
