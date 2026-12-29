import { ApiError, apiClient, getUserFacingErrorMessage, isSessionAuthenticationError, type ApiClient } from '@/src/api/client'
import { resolveImageFilename, resolveImageMimeType } from '@/src/lib/image-upload'
import { canSubmitMobileFeedback, MOBILE_FEEDBACK_MIN_TEXT_LENGTH } from '@/src/lib/mobile-feedback-validation'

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
export { MOBILE_FEEDBACK_MIN_TEXT_LENGTH }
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
}, client: Pick<ApiClient, 'post'> = apiClient) {
  const type = MOBILE_FEEDBACK_TYPES.find((item) => item.value === input.type)
  if (!type) throw new Error('请选择反馈分类')
  const content = input.content.trim()
  const attachments = input.attachments || []
  if (attachments.length > MOBILE_FEEDBACK_MAX_ATTACHMENTS) throw new Error(`最多添加 ${MOBILE_FEEDBACK_MAX_ATTACHMENTS} 张图片`)
  if (!canSubmitMobileFeedback(content, attachments.length)) throw new Error(`内容至少需要 ${MOBILE_FEEDBACK_MIN_TEXT_LENGTH} 个字，或添加图片`)
  if (!input.idempotencyKey || input.idempotencyKey.length < 16 || input.idempotencyKey.length > 128) throw new Error('提交标识无效，请稍后重试')

  return client.post<{ feedback: { id: string }; message?: string }>('/api/feedback', {
    title: `Android App · ${type.label}`,
    type: input.type,
    description: content ? buildMobileFeedbackDescription(content, input.environment) : '',
    attachments,
  }, {
    authenticated: true,
    headers: { 'Idempotency-Key': input.idempotencyKey },
  })
}

export function postMobileFeedbackImageUpload(body: FormData, client: Pick<ApiClient, 'post'> = apiClient) {
  return client.post<{ url: string; mimeType: string }>('/api/uploads/feedback-image', body, { authenticated: true })
}

export async function uploadMobileFeedbackImage(uri: string, filename: string, mimeType: string) {
  const generation = apiClient.getSessionGeneration()
  // Keep Expo's native image modules off the API module's import path. This
  // allows non-native callers (tests, web fallback) to load feedback helpers.
  const { File } = await import('expo-file-system')
  let sourceFile: InstanceType<typeof File>
  try {
    sourceFile = new File(uri)
    if (!sourceFile.exists || !Number.isFinite(sourceFile.size) || sourceFile.size <= 0) throw new Error('empty-image')
  } catch (error) {
    throw imagePreparationError('read', error)
  }
  const normalizedMime = resolveImageMimeType(mimeType, uri)
  const { prepareTopicActivityImage } = await import('@/src/lib/topic-activity-image-upload')
  let prepared: Awaited<ReturnType<typeof prepareTopicActivityImage>>
  try {
    prepared = await prepareTopicActivityImage(uri, resolveImageFilename(filename, uri, normalizedMime), normalizedMime)
  } catch (error) {
    throw imagePreparationError('prepare', error)
  }
  let preparedFile: InstanceType<typeof File>
  try {
    preparedFile = new File(prepared.uri)
    if (!preparedFile.exists || !Number.isFinite(preparedFile.size) || preparedFile.size <= 0) throw new Error('empty-image')
  } catch (error) {
    throw imagePreparationError('read', error)
  }
  const body = new FormData()
  // Use the same native File multipart path as the already-working post image
  // upload. Expo File supports Android content:// picker URIs.
  body.append('file', preparedFile as unknown as Blob, prepared.name)
  if (generation !== apiClient.getSessionGeneration()) throw new ApiError(0, 'STALE_AUTH_SESSION', '账号已切换，请重新选择图片')
  return postMobileFeedbackImageUpload(body)
}

type FeedbackImagePreparationStage = 'read' | 'prepare'
type FeedbackImagePreparationError = Error & { feedbackImageStage: FeedbackImagePreparationStage }

function imagePreparationError(stage: FeedbackImagePreparationStage, cause: unknown): FeedbackImagePreparationError {
  const error = new Error(stage === 'read' ? '无法读取该图片' : '图片处理失败') as FeedbackImagePreparationError
  error.name = 'FeedbackImagePreparationError'
  error.feedbackImageStage = stage
  if (__DEV__) console.warn('[FeedbackImage] Local image preparation failed', { stage, errorName: cause instanceof Error ? cause.name : 'UnknownError' })
  return error
}

export function getMobileFeedbackImageErrorMessage(error: unknown) {
  // Keep development diagnostics while showing users only a message that
  // describes the actual failure class.
  getUserFacingErrorMessage(error, '图片上传失败，请稍后重试')
  if (error instanceof Error && 'feedbackImageStage' in error) {
    return error.feedbackImageStage === 'read' ? '无法读取该图片，请重新选择' : '图片处理失败，请重新选择'
  }
  if (error instanceof ApiError) {
    if (isSessionAuthenticationError(error)) return '登录状态已失效，请重新登录'
    if (['NETWORK_ERROR', 'DNS_ERROR', 'TLS_ERROR', 'TIMEOUT'].includes(error.category)) return '网络连接异常，请检查网络后重试'
    if (error.status === 403) return '当前账号暂不能上传图片'
    if (error.status === 400 || error.status === 413) return error.message || '图片上传失败，请稍后重试'
  }
  return '图片上传失败，请稍后重试'
}

export function getMobileFeedbackSubmitErrorMessage(error: unknown) {
  getUserFacingErrorMessage(error, '提交失败，请稍后重试')
  if (error instanceof ApiError) {
    if (isSessionAuthenticationError(error)) return '登录状态已失效，请重新登录'
    if (['NETWORK_ERROR', 'DNS_ERROR', 'TLS_ERROR', 'TIMEOUT'].includes(error.category)) return '网络连接异常，请检查网络后重试'
    if (error.status === 403) return '当前账号暂不能提交反馈'
    if (error.status >= 500) return '提交失败，请稍后重试'
    if (error.status === 401) return '提交失败，请稍后重试'
    return error.message || '提交失败，请稍后重试'
  }
  return '提交失败，请稍后重试'
}
