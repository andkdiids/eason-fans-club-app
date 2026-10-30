import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { buildMobileFeedbackDescription, MOBILE_FEEDBACK_TYPES, submitMobileFeedback } from '../src/api/feedback'

const root = process.cwd()
const read = (file: string) => readFileSync(path.join(root, file), 'utf8')
const environment = {
  versionName: '1.0.0-beta.21',
  versionCode: 27,
  platform: 'android' as const,
  androidVersion: '16',
  deviceModel: 'Pixel test model',
}

test('feedback uses the existing supported categories and bounded environment description', () => {
  assert.deepEqual(MOBILE_FEEDBACK_TYPES.map((item) => item.value), ['SUGGESTION', 'BUG', 'CONTENT', 'OTHER'])
  const description = buildMobileFeedbackDescription('A useful feedback body', environment)
  assert.match(description, /App 版本：1\.0\.0-beta\.21/)
  assert.match(description, /versionCode：27/)
  assert.match(description, /Android：16/)
  assert.match(description, /设备型号：Pixel test model/)
  assert.ok(description.length <= 2000)
  assert.doesNotMatch(description, /IMEI|广告 ID|电话号码|精确位置/i)
})

test('feedback validates content and idempotency before using the authenticated existing API', () => {
  assert.throws(() => submitMobileFeedback({ type: 'BUG', content: '短', environment, idempotencyKey: 'retry-safe-key-1234' }), /至少需要 10/)
  assert.throws(() => submitMobileFeedback({ type: 'BUG', content: 'long enough feedback', environment, idempotencyKey: 'short' }), /标识无效/)
  const source = read('src/api/feedback.ts')
  assert.match(source, /apiClient\.post.*\/api\/feedback/)
  assert.match(source, /authenticated: true/)
  assert.match(source, /Idempotency-Key/)
  assert.match(source, /description: content \? buildMobileFeedbackDescription\(content, input\.environment\) : ''/)
})

test('feedback and updates screen reuses the shared updater and exposes loading, success and retryable failure', () => {
  const screen = read('app/feedback-and-updates.tsx')
  assert.match(screen, /useAppUpdate\(\)/)
  assert.match(screen, /checkForUpdate/)
  assert.match(screen, /showDownloadStatus/)
  assert.match(screen, /submittingRef\.current/)
  assert.match(screen, /感谢你的反馈/)
  assert.match(screen, /提交失败，请稍后重试/)
  assert.match(read('app/profile-settings.tsx'), /router\.push\('\/feedback-and-updates'\)/)
  assert.match(read('src/lib/phase6a.ts'), /featureKey: 'FEEDBACK',[^\n]*href: '\/feedback-and-updates'/)
  assert.match(read('src/lib/phase6a.ts'), /FEEDBACK: '\/feedback-and-updates'/)
  assert.match(read('app/_layout.tsx'), /Stack\.Screen name="feedback-and-updates"/)
})
