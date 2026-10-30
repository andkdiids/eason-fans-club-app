import { apiClient } from '@/src/api/client'
import { resolveImageFilename, resolveImageMimeType } from '@/src/lib/image-upload'

export const MOBILE_FEEDBACK_TYPES = [
  { value: 'SUGGESTION', label: '功能建议' },
  { value: 'BUG', label: '问题反馈' },
  { value: 'CONTENT', label: '内容问题' },
  { value: 'OTHER', label: '其他' },
] as const

export type MobileFeedbackType = typeof MOBILE_FEEDBACK_TYPES[number]['value']
export type FeedbackEnvironment = Readonly<{
  versionName: string
  versionCode: number | null
  platform: 'android'
  androidVersion: string | null
  deviceModel: string | null
}>

const DESCRIPTION_MAX_LENGTH = 2000
export const MOBILE_FEEDBACK_MAX_ATTACHMENTS = 9

export type MobileFeedbackAttachment = { url: string; mimeType: string }

function cleanEnvironmentValue(value: string | null) {
  return value?.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 100) || '未知'
}

export function buildMobileFeedbackDescription(content: string, environment: FeedbackEnvironment) {
  const details = [
    '客户端环境',
    `App 版本：${cleanEnvironmentValue(environment.versionName)}`,
    `versionCode：${environment.versionCode ?? '未知'}`,
    `平台：${environment.platform}`,
    `Android：${cleanEnvironmentValue(environment.androidVersion)}`,
    `设备型号：${cleanEnvironmentValue(environment.deviceModel)}`,
  ].join('\n')
  const suffix = `\n\n——\n${details}`
  const available = Math.max(0, DESCRIPTION_MAX_LENGTH - suffix.length)
  return `${content.trim().slice(0, available)}${suffix}`
}

export function submitMobileFeedback(input: {
  type: MobileFeedbackType
  content: string
  attachments?: MobileFeedbackAttachment[]
  environment: FeedbackEnvironment
  idempotencyKey: string
}) {
  const type = MOBILE_FEEDBACK_TYPES.find((item) => item.value === input.type)
  if (!type) throw new Error('请选择反馈分类')
  const content = input.content.trim()
  const attachments = input.attachments || []
  if (attachments.length > MOBILE_FEEDBACK_MAX_ATTACHMENTS) throw new Error(`最多添加 ${MOBILE_FEEDBACK_MAX_ATTACHMENTS} 张图片`)
  if (content.length < 10 && attachments.length === 0) throw new Error('内容至少需要 10 个字，或添加图片')
  if (!input.idempotencyKey || input.idempotencyKey.length < 16 || input.idempotencyKey.length > 128) throw new Error('提交标识无效，请稍后重试')

  return apiClient.post<{ feedback: { id: string }; message?: string }>('/api/feedback', {
    title: `Android App · ${type.label}`,
    type: input.type,
    description: content ? buildMobileFeedbackDescription(content, input.environment) : '',
    attachments,
  }, {
    authenticated: true,
    headers: { 'Idempotency-Key': input.idempotencyKey },
  })
}

export async function uploadMobileFeedbackImage(uri: string, filename: string, mimeType: string) {
  // Keep Expo's native image modules off the API module's import path. This
  // allows non-native callers (tests, web fallback) to load feedback helpers.
  const { prepareTopicActivityImage } = await import('@/src/lib/topic-activity-image-upload')
  const normalizedMime = resolveImageMimeType(mimeType, uri)
  const prepared = await prepareTopicActivityImage(uri, resolveImageFilename(filename, uri, normalizedMime), normalizedMime)
  const body = new FormData()
  body.append('file', { uri: prepared.uri, name: prepared.name, type: prepared.mimeType } as unknown as Blob)
  return apiClient.post<{ url: string; mimeType: string }>('/api/uploads/feedback-image', body, { authenticated: true })
}
