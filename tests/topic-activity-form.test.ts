import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const root = process.cwd()
const read = (path: string) => readFileSync(join(root, path), 'utf8')

test('Mobile topic forms use authenticated shared APIs for submit, history, private detail, review, reply and upload', () => {
  const api = read('src/api/activities.ts')
  assert.match(api, /\/api\/activities\/\$\{encodeURIComponent\(activityId\)\}\/form-submissions/)
  assert.match(api, /\/api\/activities\/\$\{encodeURIComponent\(activityId\)\}\/my-form-submissions/)
  assert.match(api, /\/api\/topic-activity-form-submissions\/\$\{encodeURIComponent\(submissionId\)\}/)
  assert.match(api, /\/api\/admin\/topic-activity-form-submissions\/\$\{encodeURIComponent\(submissionId\)\}\/review/)
  assert.match(api, /\/api\/admin\/topic-activity-form-submissions\/\$\{encodeURIComponent\(submissionId\)\}\/replies/)
  assert.match(api, /\/api\/uploads\/topic-activity-image/)
  assert.match(api, /authenticated: true/)
  assert.match(api, /method: 'PATCH'/)
  assert.match(api, /FormData/)
})

test('Mobile deep links focus the matching own submission and preserve paginated history', () => {
  const detail = read('app/activities/[activityId].tsx')
  const section = read('src/components/TopicActivityFormSection.tsx')
  assert.match(detail, /submissionId\?: string \| string\[\]/)
  assert.match(detail, /scrollTo\(/)
  assert.match(section, /focusSubmissionId/)
  assert.match(section, /activitiesApi\.formSubmission\(focusSubmissionId\)/)
  assert.match(section, /loadMoreMine/)
  assert.match(section, /loadMoreAdmin/)
})

test('Native form validates required fields, supports private image previews/removal and never asks for a URL', () => {
  const section = read('src/components/TopicActivityFormSection.tsx')
  const uploader = read('src/lib/topic-activity-image-upload.ts')
  assert.match(section, /请完成必填项/)
  assert.match(section, /selectTopicActivityImages/)
  assert.match(uploader, /ImagePicker\.launchImageLibraryAsync/)
  assert.match(section, /setImagesByField/)
  assert.match(section, /const \[replyDrafts, setReplyDrafts\] = useState<Record<string, ReplyDraft>>/)
  assert.match(section, /replyDrafts\[submission\.id\]/)
  assert.match(section, /updateReplyDraft\(submission\.id, \{ text: value \}\)/)
  assert.match(section, /管理员回复（可选）/)
  assert.doesNotMatch(section, /图片 URL|Image URL/i)
  assert.match(uploader, /image\/gif/)
  assert.match(uploader, /image\/heic/)
  assert.match(uploader, /image\/heif/)
  assert.match(uploader, /TARGET_BYTES/)
  assert.match(uploader, /MAX_INPUT_BYTES/)
  assert.match(uploader, /server's Sharp\/libheif normalization/)
})
