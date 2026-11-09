import assert from 'node:assert/strict'
import test from 'node:test'
import { activityRegistrationBlockedMessage, evaluateActivityRegistration, isTopicActivityType, mergeRegistrationPages, topicActivityPostPath } from '@/src/lib/event-center-rules'
import type { EventCenterActivity } from '@/src/api/event-center'

const base: Pick<EventCenterActivity, 'type' | 'status' | 'displayStatus' | 'startsAt' | 'endsAt' | 'registrationStartAt' | 'registrationEndAt'> = {
  type: 'OFFLINE', status: 'PUBLISHED', displayStatus: 'ONGOING', startsAt: '2026-11-09T00:00:00.000Z', endsAt: '2026-11-10T00:00:00.000Z', registrationStartAt: '2026-11-09T00:00:00.000Z', registrationEndAt: '2026-11-09T12:00:00.000Z',
}

test('open ordinary activity remains registrable only when server and schedule both allow it', () => {
  assert.deepEqual(evaluateActivityRegistration(base, true, Date.parse('2026-11-09T06:00:00.000Z')), { allowed: true, reason: null })
  assert.equal(evaluateActivityRegistration(base, false, Date.parse('2026-11-09T06:00:00.000Z')).reason, 'SERVER_BLOCKED')
})

test('registration closes at the server deadline and activity end while history remains readable', () => {
  assert.equal(evaluateActivityRegistration(base, true, Date.parse('2026-11-09T12:00:00.000Z')).reason, 'DEADLINE_PASSED')
  assert.equal(evaluateActivityRegistration({ ...base, registrationEndAt: null }, true, Date.parse('2026-11-10T00:00:00.000Z')).reason, 'ACTIVITY_ENDED')
  assert.equal(activityRegistrationBlockedMessage('ACTIVITY_ENDED'), '活动已结束，仍可查看活动及历史记录。')
})

test('cancelled, unpublished, future and malformed schedule states fail closed', () => {
  assert.equal(evaluateActivityRegistration({ ...base, status: 'CANCELLED', displayStatus: 'CANCELLED' }, true).reason, 'CANCELLED')
  assert.equal(evaluateActivityRegistration({ ...base, status: 'DRAFT' }, true).reason, 'NOT_PUBLISHED')
  assert.equal(evaluateActivityRegistration({ ...base, registrationStartAt: '2026-11-09T20:00:00.000Z' }, true, Date.parse('2026-11-09T06:00:00.000Z')).reason, 'NOT_OPEN')
  assert.equal(evaluateActivityRegistration({ ...base, registrationEndAt: 'not-a-date' }, true).reason, 'DEADLINE_PASSED')
})

test('topic activity is never ordinary registration and routes only through its linked post', () => {
  assert.equal(isTopicActivityType('topic_activity'), true)
  assert.equal(evaluateActivityRegistration({ ...base, type: 'TOPIC_ACTIVITY' }, true).reason, 'TOPIC_ACTIVITY')
  assert.equal(topicActivityPostPath({ type: 'TOPIC_ACTIVITY', activityPostId: 'post/with space' }), '/post/post%2Fwith%20space')
  assert.equal(topicActivityPostPath({ type: 'TOPIC_ACTIVITY', activityPostId: null }), null)
  assert.equal(topicActivityPostPath({ type: 'OFFLINE', activityPostId: 'post-one' }), null)
})


test('registration pages deduplicate both within and across pages', () => {
  const entry = (id: string) => ({ activity: { id } })
  const first = mergeRegistrationPages([], [entry('a'), entry('a'), entry('b')])
  const second = mergeRegistrationPages(first, [entry('b'), entry('c'), entry('c')])
  assert.deepEqual(second.map((item) => item.activity.id), ['a', 'b', 'c'])
})
