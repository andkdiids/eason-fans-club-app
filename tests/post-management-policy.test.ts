import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canDeleteReplyAction, postActionVisibility } from '@/src/lib/post-action-policy'
import { publishPostMutation, subscribePostMutations } from '@/src/lib/post-mutation-events'

test('ordinary viewer only sees actions authorized by the Server response', () => {
  assert.deepEqual(postActionVisibility({ viewerId: 'reader', authorId: 'author', canEdit: false, canManagePosts: false }), {
    edit: false, delete: false, pin: false, feature: false,
  })
  assert.equal(canDeleteReplyAction('commenter', 'reader', false), false)
})

test('owner gets edit only when Server says editable, and may request own deletion', () => {
  assert.deepEqual(postActionVisibility({ viewerId: 'owner', authorId: 'owner', canEdit: true, canManagePosts: false }), {
    edit: true, delete: true, pin: false, feature: false,
  })
  assert.deepEqual(postActionVisibility({ viewerId: 'owner', authorId: 'owner', canEdit: false, canManagePosts: false }), {
    edit: false, delete: true, pin: false, feature: false,
  })
  assert.equal(canDeleteReplyAction('owner', 'owner', false), true)
})

test('post_manage and reply_manage are the only admin affordance inputs', () => {
  assert.deepEqual(postActionVisibility({ viewerId: 'moderator', authorId: 'author', canEdit: true, canManagePosts: true }), {
    edit: true, delete: true, pin: true, feature: true,
  })
  assert.equal(canDeleteReplyAction('commenter', 'moderator', true), true)
})

test('mutation events reach mounted source lists and stop after unsubscribe', () => {
  const events: unknown[] = []
  const unsubscribe = subscribePostMutations((event) => events.push(event))
  publishPostMutation({ type: 'updated', postId: 'p1', patch: { title: '新标题', isFeatured: true } })
  unsubscribe()
  publishPostMutation({ type: 'deleted', postId: 'p1' })
  assert.deepEqual(events, [{ type: 'updated', postId: 'p1', patch: { title: '新标题', isFeatured: true } }])
})
