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


test('uploaded ordinary video alone preserves its draft',()=>{assert.equal(shouldPersistPostDraft({title:'',content:'',imageUrls:[],videoAssetIds:['12345678-1234-4234-8234-123456789abc']}),true)})
