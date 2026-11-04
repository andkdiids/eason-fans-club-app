import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { buildMobileFeedbackDescription, getMobileFeedbackImageErrorMessage, getMobileFeedbackSubmitErrorMessage, MOBILE_FEEDBACK_MAX_ATTACHMENTS, MOBILE_FEEDBACK_MIN_TEXT_LENGTH, MOBILE_FEEDBACK_TYPES, postMobileFeedbackImageUpload, submitMobileFeedback } from '../src/api/feedback'
import { ApiClient, ApiError } from '../src/api/client'
import { canSubmitMobileFeedback, mobileFeedbackLengthHint, mobileFeedbackTextLength } from '../src/lib/mobile-feedback-validation'

const root = process.cwd()
const read = (file: string) => readFileSync(path.join(root, file), 'utf8')
const environment = {
  versionName: '1.0.0-beta.21',
  versionCode: 31,
  platform: 'android' as const,
  androidVersion: '16',
  deviceModel: 'Pixel test model',
}

test('feedback uses the existing supported categories and bounded environment description', () => {
  assert.deepEqual(MOBILE_FEEDBACK_TYPES.map((item) => item.value), ['SUGGESTION', 'BUG', 'CONTENT', 'OTHER'])
  const description = buildMobileFeedbackDescription('A useful feedback body', environment)
  assert.match(description, /App 版本：1\.0\.0-beta\.21/)
  assert.match(description, /versionCode：31/)
  assert.match(description, /Android：16/)
  assert.match(description, /设备型号：Pixel test model/)
  assert.ok(description.length <= 2000)
  assert.doesNotMatch(description, /IMEI|广告 ID|电话号码|精确位置/i)
})

test('feedback validates content and idempotency before using the authenticated existing API', () => {
  assert.throws(() => submitMobileFeedback({ type: 'BUG', content: '短', environment, idempotencyKey: 'retry-safe-key-1234' }), /至少需要 10/)
  assert.throws(() => submitMobileFeedback({ type: 'BUG', content: 'long enough feedback', environment, idempotencyKey: 'short' }), /标识无效/)
  const source = read('src/api/feedback.ts')
  assert.match(source, /client\.post.*\/api\/feedback/)
  assert.match(source, /authenticated: true/)
  assert.match(source, /Idempotency-Key/)
  assert.match(source, /description: content \? buildMobileFeedbackDescription\(content, input\.environment\) : ''/)
})

test('feedback character count matches trimmed JavaScript length for text, whitespace and emoji', () => {
  assert.equal(MOBILE_FEEDBACK_MIN_TEXT_LENGTH, 10)
  assert.equal(mobileFeedbackTextLength(''), 0)
  assert.equal(mobileFeedbackTextLength('   \n  '), 0)
  assert.equal(mobileFeedbackTextLength('  123456789  '), 9)
  assert.equal(mobileFeedbackTextLength('  1234567890  '), 10)
  assert.equal(mobileFeedbackTextLength('中文反馈内容测试'), 8)
  assert.equal(mobileFeedbackTextLength('English123'), 10)
  assert.equal(mobileFeedbackTextLength('12345678😀'), 10)
  assert.equal(mobileFeedbackLengthHint('', 0), '至少输入 10 个字，或添加图片')
  assert.equal(mobileFeedbackLengthHint('123456789', 0), '还需输入 1 个字')
  assert.equal(mobileFeedbackLengthHint('1234567890', 0), null)
  assert.equal(mobileFeedbackLengthHint('123456789012', 0), null)
})

test('feedback supports valid text, up to nine uploaded images and image-only submissions', () => {
  assert.equal(canSubmitMobileFeedback('', 0), false)
  assert.equal(canSubmitMobileFeedback('short', 0), false)
  assert.equal(canSubmitMobileFeedback('1234567890', 0), true)
  assert.equal(canSubmitMobileFeedback('short', 1), true)
  assert.equal(MOBILE_FEEDBACK_MAX_ATTACHMENTS, 9)
  assert.match(read('app/feedback-and-updates.tsx'), /还需输入|mobileFeedbackLengthHint/)
  assert.match(read('app/feedback-and-updates.tsx'), /正在上传…/)
  assert.match(read('app/feedback-and-updates.tsx'), /图片上传失败，请重试或移除图片/)
})

test('Android feedback uploads through Expo File multipart and the active authenticated API client', () => {
  const source = read('src/api/feedback.ts')
  assert.match(source, /new File\(uri\)/)
  assert.match(source, /new File\(prepared\.uri\)/)
  assert.match(source, /body\.append\('file', preparedFile as unknown as Blob, prepared\.name\)/)
  assert.match(source, /postMobileFeedbackImageUpload\(body\)/)
  assert.match(source, /client\.post.*\/api\/uploads\/feedback-image[\s\S]*authenticated: true/)
  assert.doesNotMatch(source, /base64|data:image/iu)
  assert.match(source, /feedbackImageStage/)
})

test('feedback image errors distinguish unreadable, network, upload, permission and confirmed expired auth', () => {
  assert.equal(getMobileFeedbackImageErrorMessage(Object.assign(new Error(), { feedbackImageStage: 'read' })), '无法读取该图片，请重新选择')
  assert.equal(getMobileFeedbackImageErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'network failed')), '网络连接异常，请检查网络后重试')
  assert.equal(getMobileFeedbackImageErrorMessage(new ApiError(502, 'UPLOAD_FAILED', 'server error')), '图片上传失败，请稍后重试')
  assert.equal(getMobileFeedbackImageErrorMessage(new ApiError(403, 'FORBIDDEN', 'denied')), '当前账号暂不能上传图片')
  assert.equal(getMobileFeedbackImageErrorMessage(new ApiError(400, 'UNSUPPORTED_IMAGE', '不支持的图片格式')), '不支持的图片格式')
  assert.equal(getMobileFeedbackImageErrorMessage(new ApiError(401, 'UNAUTHENTICATED', 'expired')), '登录状态已失效，请重新登录')
  assert.equal(getMobileFeedbackImageErrorMessage(new ApiError(401, 'HTTP_401', '操作未完成，请稍后重试')), '图片上传失败，请稍后重试')
})

test('feedback submit only reports expired login after confirmed 401; ordinary server errors stay submission errors', () => {
  assert.equal(getMobileFeedbackSubmitErrorMessage(new ApiError(401, 'UNAUTHENTICATED', 'expired')), '登录状态已失效，请重新登录')
  assert.equal(getMobileFeedbackSubmitErrorMessage(new ApiError(401, 'HTTP_401', '操作未完成，请稍后重试')), '提交失败，请稍后重试')
  assert.equal(getMobileFeedbackSubmitErrorMessage(new ApiError(500, 'SERVER_ERROR', 'database error')), '提交失败，请稍后重试')
  assert.equal(getMobileFeedbackSubmitErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'fetch failed')), '网络连接异常，请检查网络后重试')
  assert.equal(getMobileFeedbackSubmitErrorMessage(new ApiError(400, 'VALIDATION', '请填写反馈标题')), '请填写反馈标题')
})

test('feedback requests follow the currently active account credential for A then B', async () => {
  const client = new ApiClient('https://api.example.test')
  client.configureAuthSession({
    getRefreshToken: async () => 'refresh-test-only',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => ({ accessToken: 'refreshed', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'refreshed-r', refreshTokenExpiresAt: '2099-02-01T00:00:00Z' }),
  })
  const originalFetch = globalThis.fetch
  const authorization: string[] = []
  const credentials: RequestCredentials[] = []
  globalThis.fetch = async (_input, init) => {
    authorization.push(new Headers(init?.headers).get('Authorization') || '')
    credentials.push(init?.credentials as RequestCredentials)
    return new Response(JSON.stringify({ feedback: { id: 'feedback-test' } }), { status: 201 })
  }
  try {
    client.setAccessToken('account-a-access')
    await client.post('/api/feedback', { type: 'BUG' }, { authenticated: true })
    client.setAccessToken('account-b-access')
    await client.post('/api/feedback', { type: 'BUG' }, { authenticated: true })
    assert.deepEqual(authorization, ['Bearer account-a-access', 'Bearer account-b-access'])
    assert.deepEqual(credentials, ['omit', 'omit'])
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('feedback text and image uploads use the shared Bearer client, including a two-image submission', async () => {
  const client = new ApiClient('https://ecfc.fans')
  client.configureAuthSession({
    getSessionId: async () => 'account-a',
    getRefreshToken: async () => 'refresh-account-a',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => ({ accessToken: 'refreshed', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'refreshed-r', refreshTokenExpiresAt: '2099-02-01T00:00:00Z' }),
  })
  client.setAccessToken('account-a-access')
  const originalFetch = globalThis.fetch
  const requests: { url: string; method: string; authorization: string; credentials: RequestCredentials | undefined; body: BodyInit | null | undefined }[] = []
  let uploadCount = 0
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    const path = new URL(url).pathname
    requests.push({
      url,
      method: init?.method || 'GET',
      authorization: new Headers(init?.headers).get('Authorization') || '',
      credentials: init?.credentials as RequestCredentials | undefined,
      body: init?.body,
    })
    if (path === '/api/uploads/feedback-image') {
      uploadCount += 1
      return new Response(JSON.stringify({ url: `https://ecfc.fans/uploads/feedback-${uploadCount}.webp`, mimeType: 'image/webp' }), { status: 200 })
    }
    return new Response(JSON.stringify({ feedback: { id: 'feedback-with-images' }, message: '反馈已提交' }), { status: 201 })
  }
  try {
    const firstForm = new FormData()
    firstForm.append('file', new Blob(['first image']), 'first.png')
    const secondForm = new FormData()
    secondForm.append('file', new Blob(['second image']), 'second.png')
    const first = await postMobileFeedbackImageUpload(firstForm, client)
    const second = await postMobileFeedbackImageUpload(secondForm, client)
    const response = await submitMobileFeedback({
      type: 'BUG',
      content: '1234567890',
      attachments: [first, second],
      environment,
      idempotencyKey: 'feedback-two-image-submit-01',
    }, client)

    assert.equal(response.feedback.id, 'feedback-with-images')
    assert.deepEqual(requests.map((request) => new URL(request.url).pathname), [
      '/api/uploads/feedback-image',
      '/api/uploads/feedback-image',
      '/api/feedback',
    ])
    assert.ok(requests.every((request) => request.authorization === 'Bearer account-a-access'))
    assert.ok(requests.every((request) => request.credentials === 'omit'))
    assert.ok(requests.slice(0, 2).every((request) => request.body instanceof FormData))
    const submitBody = JSON.parse(String(requests[2].body)) as { description: string; attachments: { url: string }[] }
    assert.ok(submitBody.description.startsWith('1234567890'))
    assert.deepEqual(submitBody.attachments.map((attachment) => attachment.url), [first.url, second.url])
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('feedback failure preserves draft and image selection; retry/removal remain available', () => {
  const screen = read('app/feedback-and-updates.tsx')
  assert.match(screen, /image\.state === 'failed'/)
  assert.match(screen, />重试<\/Text>/)
  assert.match(screen, /accessibilityLabel="移除反馈图片"/)
  assert.match(screen, /catch \(error\) \{\s*setMessage\(getMobileFeedbackSubmitErrorMessage\(error\)\)/)
  assert.match(screen, /setSuccess\(true\)[\s\S]*?setContent\(''\)[\s\S]*?setAttachments\(\[\]\)/)
  assert.match(screen, /lengthHint = mobileFeedbackLengthHint\(content, attachments\.length\)/)
})

test('feedback and updates screen reuses the shared updater and exposes loading, success and retryable failure', () => {
  const screen = read('app/feedback-and-updates.tsx')
  const feedbackApi = read('src/api/feedback.ts')
  assert.match(screen, /useAppUpdate\(\)/)
  assert.match(screen, /checkForUpdate/)
  assert.match(screen, /showDownloadStatus/)
  assert.match(screen, /submittingRef\.current/)
  assert.match(screen, /感谢你的反馈/)
  assert.match(screen, /getMobileFeedbackSubmitErrorMessage\(error\)/)
  assert.match(feedbackApi, /getUserFacingErrorMessage\(error, '提交失败，请稍后重试'\)/)
  assert.match(read('app/profile-settings.tsx'), /router\.push\('\/feedback-and-updates'\)/)
  assert.match(read('src/lib/phase6a.ts'), /featureKey: 'FEEDBACK',[^\n]*href: '\/feedback-and-updates'/)
  assert.match(read('src/lib/phase6a.ts'), /FEEDBACK: '\/feedback-and-updates'/)
  assert.match(read('app/_layout.tsx'), /Stack\.Screen name="feedback-and-updates"/)
})
