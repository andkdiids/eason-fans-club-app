import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  isDuplicateNotificationNavigation,
  navigateResolvedNotification,
  notificationNavigationKey,
  resolveNotificationRoute,
} from '../src/lib/notification-route'
import type { AppNotification } from '../src/types/notification'

const root = process.cwd()
const source = (relativePath: string) => readFileSync(join(root, relativePath), 'utf8')

function notification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'notification-1',
    source: 'personal',
    type: 'FRIEND_REQUEST',
    typeLabel: '好友',
    category: 'application',
    title: '好友申请',
    content: '有人向你发送了好友申请',
    imageUrl: null,
    key: 'friend-request:request-1',
    link: '/friends#received-requests',
    targetUrl: '/friends#received-requests',
    actorName: 'roin',
    actorUid: 8,
    actorAvatarUrl: null,
    isRead: false,
    readAt: null,
    createdAt: '2026-09-21T00:00:00.000Z',
    ...overrides,
  }
}

test('incoming and already-handled friend requests open the existing received requests screen', () => {
  const target = resolveNotificationRoute(notification())
  assert.equal(target.targetKind, 'friend-requests')
  assert.equal(target.route, '/friend-requests')
  assert.equal(target.resolvedRoute, '/friend-requests')

  const handled = resolveNotificationRoute(notification({ isRead: true, readAt: '2026-09-21T00:01:00.000Z' }))
  assert.equal(handled.route, '/friend-requests')
  assert.match(source('app/friend-requests.tsx'), /useState<'received' \| 'sent'>\('received'\)/)
})

test('accepted friend request opens the actor profile with a normalized public UID', () => {
  const target = resolveNotificationRoute(notification({
    title: '好友申请已通过',
    key: 'friend-request-accepted:request-1',
  }))
  assert.equal(target.targetKind, 'profile')
  assert.deepEqual(target.route, { pathname: '/user/[uid]', params: { uid: '00008' } })
  assert.equal(target.resolvedRoute, '/user/00008')
})

test('new FOLLOW notifications open the follower profile rather than the legacy request inbox', () => {
  const target = resolveNotificationRoute(notification({
    type: 'FOLLOW',
    actorUid: 42,
    title: '你有新的关注者',
    key: null,
    link: '/users/internal-user-id',
    targetUrl: '/users/internal-user-id',
  }))
  assert.equal(target.targetKind, 'profile')
  assert.deepEqual(target.route, { pathname: '/user/[uid]', params: { uid: '00042' } })
})

test('admin post-review notices deep-link to the native review detail while other review kinds are not misrouted', () => {
  const review = resolveNotificationRoute(notification({ type: 'REVIEW', category: 'review', key: null, link: '/admin/review?type=post&targetId=post-1', targetUrl: '/admin/review?type=post&targetId=post-1' }))
  assert.equal(review.targetKind, 'admin-review')
  assert.deepEqual(review.route, { pathname: '/admin/reviews/[id]', params: { id: 'post-1' } })
  const unsupported = resolveNotificationRoute(notification({ type: 'REVIEW', category: 'review', key: null, link: '/admin/review?type=today&targetId=today-1', targetUrl: '/admin/review?type=today&targetId=today-1' }))
  assert.equal(unsupported.route, null)
  assert.match(unsupported.message || '', /此类审核暂未接入移动端/)
})

test('normal-user post moderation results retain the post detail destination', () => {
  const target = resolveNotificationRoute(notification({ type: 'ADMIN', category: 'system', key: 'post-review-result:post-1', link: '/posts/post-1', targetUrl: '/posts/post-1' }))
  assert.equal(target.targetKind, 'post')
  assert.deepEqual(target.route, { pathname: '/post/[postId]', params: { postId: 'post-1' } })
})

test('conversation targets open the native message detail and missing post targets show safe feedback', () => {
  const message = resolveNotificationRoute(notification({ type: 'MESSAGE', category: 'message', key: null, link: '/messages/conversation-1', targetUrl: '/messages/conversation-1' }))
  assert.equal(message.targetKind, 'message')
  assert.deepEqual(message.route, { pathname: '/messages/[conversationId]', params: { conversationId: 'conversation-1' } })
  const missingPost = resolveNotificationRoute(notification({ type: 'ADMIN', key: null, link: '/posts/', targetUrl: '/posts/' }))
  assert.equal(missingPost.route, null)
  assert.equal(missingPost.message, '内容已不存在。')
})

test('friend accepted safely falls back to requests when the actor public UID is unavailable', () => {
  const target = resolveNotificationRoute(notification({
    key: 'friend-request-accepted:request-1',
    actorUid: null,
  }))
  assert.equal(target.route, '/friend-requests')
})

test('post and comment reply notifications retain post navigation', () => {
  for (const link of ['/posts/post-1', '/posts/post-2?focus=comment-1']) {
    const target = resolveNotificationRoute(notification({ type: 'REPLY', key: null, link, targetUrl: link }))
    assert.equal(target.targetKind, 'post')
    assert.deepEqual(target.route, {
      pathname: '/post/[postId]',
      params: link.includes('post-1') ? { postId: 'post-1', comments: '1' } : { postId: 'post-2', focus:'comment-1' },
    })
  }
})

test('topic form review and admin-reply notifications open the activity and focus the exact submission', () => {
  const link = '/activities/activity-42?submissionId=form-93'
  const target = resolveNotificationRoute(notification({ type: 'ACTIVITY', category: 'activity', key: 'topic-activity-form-reply:reply-1', link, targetUrl: link }))
  assert.equal(target.targetKind, 'topic-activity')
  assert.deepEqual(target.route, { pathname: '/activities/[activityId]', params: { activityId: 'activity-42', submissionId: 'form-93' } })
  assert.equal(target.resolvedRoute, link)
})

test('ordinary activity result notifications return to Event Center while topic notifications retain the V2 route', () => {
  const ordinaryLink = '/activities/activity-51?nativeTarget=event-center'
  const ordinary = resolveNotificationRoute(notification({ type: 'ACTIVITY', category: 'activity', key: null, link: ordinaryLink, targetUrl: ordinaryLink }))
  assert.equal(ordinary.targetKind, 'activity')
  assert.deepEqual(ordinary.route, { pathname: '/event-center/[activityId]', params: { activityId: 'activity-51' } })
  const legacyWebPath = resolveNotificationRoute(notification({ type: 'ACTIVITY', category: 'activity', key: null, link: '/event-center/activity-51', targetUrl: '/event-center/activity-51' }))
  assert.equal(legacyWebPath.targetKind, 'activity')
  const topic = resolveNotificationRoute(notification({ type: 'ACTIVITY', category: 'activity', key: null, link: '/activities/activity-52', targetUrl: '/activities/activity-52' }))
  assert.equal(topic.targetKind, 'topic-activity')
  assert.deepEqual(topic.route, { pathname: '/activities/[activityId]', params: { activityId: 'activity-52' } })
})

test('salon notifications use only the actual native owner and detail routes', () => {
  const mine = resolveNotificationRoute(notification({ type: 'SYSTEM', key: null, link: '/salon/mine', targetUrl: '/salon/mine' }))
  assert.equal(mine.route, '/salon/mine')
  const post = resolveNotificationRoute(notification({ type: 'SYSTEM', key: null, link: '/salon/salon-2#salon-comments', targetUrl: '/salon/salon-2#salon-comments' }))
  assert.deepEqual(post.route, { pathname: '/salon/[postId]', params: { postId: 'salon-2' } })
  assert.equal(resolveNotificationRoute(notification({ type: 'SYSTEM', key: null, link: '/salon/upload', targetUrl: '/salon/upload' })).route, null)
  assert.equal(resolveNotificationRoute(notification({ type: 'SYSTEM', key: null, link: '/salon/a%2Fb', targetUrl: '/salon/a%2Fb' })).route, null)
})

test('mark-read failure never blocks navigation', async () => {
  const target = resolveNotificationRoute(notification())
  const routes: unknown[] = []
  const navigated = navigateResolvedNotification(target, {
    markRead: async () => { throw new Error('network unavailable') },
    navigate: (route) => routes.push(route),
  })
  assert.equal(navigated, true)
  assert.deepEqual(routes, ['/friend-requests'])
  await new Promise((resolve) => setImmediate(resolve))
})

test('unknown and unsupported notification targets do not navigate or crash', () => {
  const target = resolveNotificationRoute(notification({
    source: 'system',
    type: 'SYSTEM',
    key: null,
    link: '/unsupported-feature',
    targetUrl: '/unsupported-feature',
    actorUid: null,
  }))
  let navigationCount = 0
  assert.equal(target.targetKind, 'unsupported')
  assert.equal(navigateResolvedNotification(target, { navigate: () => { navigationCount += 1 } }), false)
  assert.equal(navigationCount, 0)
})

test('notification navigation suppresses rapid duplicate pushes but permits a later tap', () => {
  const item = notification()
  const key = notificationNavigationKey(item)
  const stamp = { key, at: 1_000 }
  assert.equal(isDuplicateNotificationNavigation(stamp, key, 1_200), true)
  assert.equal(isDuplicateNotificationNavigation(stamp, key, 1_751), false)
  assert.equal(isDuplicateNotificationNavigation(stamp, notificationNavigationKey(notification({ id: 'notification-2' })), 1_200), false)
})

test('notification screen uses push for Android back and keeps read navigation non-blocking', () => {
  const screen = source('app/(tabs)/notifications.tsx')
  assert.match(screen, /navigate: \(route\) => router\.push\(route\)/)
  assert.doesNotMatch(screen, /router\.replace/)
  assert.match(screen, /markRead: item\.isRead \? undefined/)
  assert.match(screen, /\[NOTIFICATION_NAV\]/)
  assert.match(screen, /Alert\.alert\('无法打开通知'/)
  assert.doesNotMatch(screen, /accessToken|refreshToken|Authorization|Cookie|password|Secret/)
})

test('clinic reply notification opens native detail with the consultation focus', () => {
  const target = resolveNotificationRoute(notification({
    type: 'REPLY',
    targetUrl: '/clinic/crecord123?focus=cconsult123',
  }))
  assert.equal(target.targetKind, 'clinic')
  assert.deepEqual(target.route, {
    pathname: '/clinic/[recordId]',
    params: { recordId: 'crecord123', focus: 'cconsult123' },
  })
})

test('clinic notification discards malformed focus identifiers', () => {
  const target = resolveNotificationRoute(notification({ type: 'REPLY', targetUrl: '/clinic/crecord123?focus=%2Fother' }))
  assert.deepEqual(target.route, { pathname: '/clinic/[recordId]', params: { recordId: 'crecord123' } })
})
