import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('Mobile topic activity screens consume the shared activity, detail, and participation APIs', () => {
  const api = read('src/api/activities.ts')
  const list = read('app/activities/index.tsx')
  const detail = read('app/activities/[activityId].tsx')
  assert.match(api, /\/api\/activities\?type=TOPIC_ACTIVITY/)
  assert.match(api, /\/api\/activities\/\$\{encodeURIComponent\(activityId\)\}/)
  assert.match(api, /\/api\/activities\/me\/topic-participations/)
  assert.match(api, /authenticated:\s*true/g)
  assert.match(list, /activitiesApi\.listTopics\(nextPage, filter\)/)
  assert.match(list, /activitiesApi\.mine\(nextPage\)/)
  assert.match(detail, /activitiesApi\.detail\(activityId\)/)
  assert.match(detail, /router\.push\(`\/post\/\$\{activity\.activityPostId\}`\)/)
})

test('Mobile activity-post comments show server-owned status and admin inline review only', () => {
  const detail = read('app/post/[postId].tsx')
  const api = read('src/api/activities.ts')
  const replyApi = read('src/api/replies.ts')
  assert.match(replyApi, /topicStatus\?: TopicReviewFilter/)
  assert.match(detail, /canReviewTopicActivity && reply\.topicActivitySubmission\.status === 'PENDING'/)
  assert.match(detail, /activitiesApi\.reviewSubmission\(submission\.id, nextStatus\)/)
  assert.match(detail, /setTopicReviewFilter\(filter\)/)
  assert.match(detail, /setReplies\(\(current\) => updateReplyTree\(current, reply\.id, update\)\)/)
  assert.match(api, /\/api\/admin\/topic-activity-submissions\/\$\{encodeURIComponent\(submissionId\)\}/)
})

test('Mobile review status remains attached to each comment, not locally counted as extra participation', () => {
  const types = read('src/types/post.ts')
  const detail = read('app/post/[postId].tsx')
  assert.match(types, /topicActivitySubmission\?:\s*\{/)
  assert.match(types, /alreadyCounted:\s*boolean/)
  assert.match(detail, /本次通过不会重复累计活动次数或重复获得奖励/)
  assert.match(detail, /reply\.topicActivitySubmission\.status === 'APPROVED' \? '已通过'/)
})

test('Plaza topic activity cards show the shared activity label, deadline, and server reward summary', () => {
  const card = read('src/components/PlazaMasonryCard.tsx')
  const types = read('src/types/post.ts')
  assert.match(types, /activityPinned\?: boolean/)
  assert.match(types, /rewardBadgeCount\?: number/)
  assert.match(card, /post\.activity\?\.type === 'TOPIC_ACTIVITY'/)
  assert.match(card, />话题活动<\/Text>/)
  assert.match(card, /formatServerDate\(topicActivity\.endsAt\)/)
  assert.match(card, /topicRewards/)
})
