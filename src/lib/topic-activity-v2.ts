import { ApiError } from '@/src/api/client'
import type { TopicAction, TopicEntry, TopicV2View } from '@/src/types/topic-activity-v2'

const activityLabels: Record<string, string> = { UPCOMING: '即将开始', ONGOING: '进行中', ENDED: '已结束', CANCELLED: '已取消' }
const reviewLabels: Record<string, string> = { NOT_STARTED: '尚未提交', PENDING: '审核中', APPROVED: '审核通过', REJECTED: '审核驳回', WITHDRAWN: '已撤回', GRANTED: '奖励已发放' }
const rewardLabels: Record<string, string> = { GRANTED: '已发放', PENDING: '待发放 / 审核中', PROCESSING: '发放处理中', PARTIAL: '部分发放', FAILED: '发放处理中', CANCELLED: '已取消', NOT_ELIGIBLE: '尚未获得奖励资格' }
export const activityStatusLabel = (status: string) => activityLabels[status] || '暂不可用'
export const topicReviewLabel = (status: string) => reviewLabels[status] || '暂不可用'
export const topicRewardLabel = (status: string) => rewardLabels[status] || '状态待更新'
export function entryProgress(view: TopicV2View, entryId: string) {
  const submissions = view.myProgress?.submissions.filter((row) => row.rewardEntryId === entryId) || []
  const rank: Record<string, number> = { APPROVED: 4, PENDING: 3, REJECTED: 2, WITHDRAWN: 1 }
  const submission = [...submissions].sort((a, b) => (rank[b.status] || 0) - (rank[a.status] || 0) || b.submittedAt.localeCompare(a.submittedAt))[0]
  const grants = view.myProgress?.grants.filter((row) => row.rewardEntryId === entryId) || []
  const paid = grants.filter((row) => row.status === 'GRANTED')
  return { submission, status: paid.length ? 'GRANTED' : submission?.status || 'NOT_STARTED', points: paid.reduce((sum, row) => sum + (row.points || 0), 0) }
}
/** Fail closed when a deployed Server has not yet provided the candidate action contract. */
export function entryAction(view: TopicV2View, entry: TopicEntry): TopicAction {
  return view.availability?.entries[entry.id] || { canSubmit: false, code: 'SERVER_UPDATE_REQUIRED' }
}
export function topicActionMessage(action?: TopicAction) {
  if (action?.canSubmit) return ''
  const messages: Record<string, string> = {
    UNAUTHENTICATED: '登录后参与', TOPIC_V2_DISABLED: '暂未开放', TOPIC_V2_PLATFORM_DISABLED: '平台任务暂未开放', TOPIC_V2_ENTRY_NOT_FOUND: '任务暂不可用',
    ACTIVITY_CANCELLED: '活动已取消，仍可查看历史', TOPIC_V2_RESUBMISSION_NOT_ALLOWED: '该入口已提交或暂不允许重提，请查看记录',
    TOPIC_V2_MAX_ENTRIES_REACHED: '已达到奖励入口数量限制', TOPIC_V2_MAX_PLATFORMS_REACHED: '已达到可领奖平台数量限制',
    TOPIC_V2_WINDOW_CLOSED: '当前不在此项目的参与时间内', TOPIC_V2_IMAGES_DISABLED: '活动图片附件暂不可用',
    POLL_DISABLED: '投票暂未开放', POLL_CLOSED: '当前不在投票时间内', POLL_ALREADY_SUBMITTED: '已投票，本活动不允许修改',
    TEST_DISABLED: '测试暂未开放', TEST_RETAKE_NOT_ALLOWED: '已完成测试，可查看历史结果',
    TOPIC_V2_FIXED_REWARD_DISABLED: '固定奖励暂未开放', TOPIC_V2_FIXED_REWARD_ALREADY_GRANTED: '固定奖励已发放',
    TOPIC_V2_FIXED_REWARD_PENDING: '固定奖励申请处理中', TOPIC_V2_FIXED_REWARD_REJECTED: '固定奖励申请未通过', TOPIC_V2_FIXED_REWARD_NOT_ELIGIBLE: '请先完成指定的站内参与行为',
    AUTH_REQUIRED: '登录后参与', ACTIVITY_NOT_STARTED: '活动尚未开始', ACTIVITY_ENDED: '活动已结束，仍可查看历史',
    ACTIVITY_CLOSED: '活动已关闭，仍可查看历史', ALREADY_SUBMITTED: '已提交，请等待审核',
    ALREADY_APPROVED: '审核已通过', ALREADY_GRANTED: '奖励已发放', RESUBMIT_NOT_ALLOWED: '该任务暂不允许重新提交',
    LIMIT_REACHED: '已达到参与限制', WINDOW_CLOSED: '当前不在此任务的参与时间内', IMAGES_DISABLED: '该任务图片暂不可用',
    SERVER_UPDATE_REQUIRED: '活动服务待更新，请稍后重试', DISABLED: '暂未开放',
  }
  return messages[action?.code || ''] || '当前暂不可提交，请刷新进度后重试'
}
export function topicErrorMessage(error: unknown, fallback = '活动暂时无法加载') {
  if (!(error instanceof ApiError)) return fallback
  if (error.status === 0) return '网络暂时无法连接，请检查网络后重试'
  if (error.status === 401) return '登录状态已失效，请重新登录'
  if (error.status === 403) return '当前账号无权进行此操作'
  if (error.status === 404) return '活动或记录不存在，可能已被移除'
  if (error.status === 409) return error.message || '状态已变化，请刷新后重试'
  if (error.status === 422 || error.status === 400) return error.message || '请检查提交内容'
  if (error.status === 429) return '操作过于频繁，请稍后再试'
  if (error.status >= 500) return '活动服务暂时不可用，请稍后重试'
  return fallback
}
export function togglePollChoice(current: string[], id: string, mode: 'SINGLE' | 'MULTI', max: number) {
  if (current.includes(id)) return current.filter((item) => item !== id)
  if (mode === 'SINGLE') return [id]
  return current.length < max ? [...current, id] : current
}
export function validateTaskProof(entry: TopicEntry, assetIds: string[], remark: string) {
  if (new Set(assetIds).size !== assetIds.length) return '不能重复使用同一张截图'
  if (assetIds.length < entry.minImages || assetIds.length > entry.maxImages) return `请选择 ${entry.minImages}—${entry.maxImages} 张截图`
  if (remark.length > 2000) return '备注不能超过 2000 字'
  return null
}
