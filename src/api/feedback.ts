import { apiClient } from '@/src/api/client'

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
  environment: FeedbackEnvironment
  idempotencyKey: string
}) {
  const type = MOBILE_FEEDBACK_TYPES.find((item) => item.value === input.type)
  if (!type) throw new Error('请选择反馈分类')
  const content = input.content.trim()
  if (content.length < 10) throw new Error('反馈内容至少需要 10 个字')
  if (!input.idempotencyKey || input.idempotencyKey.length < 16 || input.idempotencyKey.length > 128) throw new Error('提交标识无效，请稍后重试')

  return apiClient.post<{ feedback: { id: string }; message?: string }>('/api/feedback', {
    title: `Android App · ${type.label}`,
    type: input.type,
    description: buildMobileFeedbackDescription(content, input.environment),
  }, {
    authenticated: true,
    headers: { 'Idempotency-Key': input.idempotencyKey },
  })
}
