import { apiClient, ApiClient, ApiError } from '@/src/api/client'
import { uploadTopicActivityImage } from '@/src/api/activities'
import type { TopicAddress, TopicAddressView, TopicAttempt, TopicLotteryView, TopicPollView, TopicTask, TopicV2View } from '@/src/types/topic-activity-v2'

const path = (id: string) => `/api/activities/${encodeURIComponent(id)}/v2`
const auth = { authenticated: true } as const
function record(payload: unknown): payload is Record<string, unknown> { return Boolean(payload) && typeof payload === 'object' && !Array.isArray(payload) }
function contract<T>(check: (value: Record<string, unknown>) => boolean) {
  return (payload: unknown): T => {
    if (record(payload) && payload.__ecfcJsonParseError === true) throw new ApiError(502, 'JSON_PARSE_ERROR', '活动服务返回内容无法解析', undefined, 'JSON_PARSE_ERROR')
    if (!record(payload) || !check(payload)) throw new ApiError(502, 'TOPIC_V2_INVALID_RESPONSE', '活动数据暂时无法读取，请稍后重试')
    return payload as T
  }
}
function viewContract(payload: unknown): TopicV2View {
  if (record(payload) && payload.__ecfcJsonParseError === true) throw new ApiError(502, 'JSON_PARSE_ERROR', '活动服务返回内容无法解析', undefined, 'JSON_PARSE_ERROR')
  const value = payload as TopicV2View | null
  if (!value || !value.activity || typeof value.activity.id !== 'string' || !Array.isArray(value.entries)
    || value.entries.some((entry) => !entry || typeof entry.id !== 'string' || typeof entry.platformKey !== 'string')
    || (value.myProgress !== null && (!value.myProgress || !Array.isArray(value.myProgress.submissions) || !Array.isArray(value.myProgress.grants) || !Array.isArray(value.myProgress.testAttempts)))
    || (value.program !== null && (value.program?.version !== 2 || !value.program.platformRewards || !value.program.fixedReward || !value.program.medal || !value.program.poll || !value.program.test || !Array.isArray(value.program.poll.options) || !Array.isArray(value.program.test.questions)))) {
    throw new ApiError(502, 'TOPIC_V2_INVALID_RESPONSE', '活动数据暂时无法读取，请稍后重试')
  }
  return value
}
/** All identity, refresh, beta access, and transport handling stay in the shared client. */
export class TopicActivityV2Api {
  constructor(private readonly client: ApiClient = apiClient) {}
  view(id: string) { return this.client.get<TopicV2View>(path(id), auth, viewContract) }
  tasks(id: string) { return this.client.get<{ submissions: TopicTask[] }>(path(id) + '/tasks', auth, contract<{ submissions: TopicTask[] }>((value) => Array.isArray(value.submissions))) }
  submit(id: string, rewardEntryId: string, assetIds: string[], remark: string) {
    return this.client.post<{ submission: TopicTask }>(path(id) + '/tasks', { rewardEntryId, assetIds, remark }, auth)
  }
  uploadProof(id: string, entryId: string, uri: string, name: string, mime: string) {
    return uploadTopicActivityImage(id, 'FORM_ANSWER', uri, name, mime, entryId, this.client)
  }
  claimFixed(id: string) { return this.client.post<{ pendingReview: boolean }>(path(id) + '/fixed-reward', {}, auth) }
  poll(id: string) { return this.client.get<TopicPollView>(path(id) + '/poll', auth, contract<TopicPollView>((value) => record(value.poll) && Array.isArray(value.poll.options) && Array.isArray(value.myChoices))) }
  vote(id: string, choices: string[]) { return this.client.post(path(id) + '/poll', { choices }, auth) }
  submitTest(id: string, answers: Record<string, string>, requestKey: string) {
    return this.client.post<{ attempt: TopicAttempt }>(path(id) + '/test', { answers, requestKey }, auth, contract<{ attempt: TopicAttempt }>((value) => record(value.attempt) && typeof value.attempt.id === 'string' && record(value.attempt.resultSnapshot)))
  }
  attempts(id: string) { return this.client.get<{ attempts: TopicAttempt[] }>(path(id) + '/attempts', auth, contract<{ attempts: TopicAttempt[] }>((value) => Array.isArray(value.attempts))) }
  lottery(id: string, page = 1, pageSize = 20) { return this.client.get<TopicLotteryView>(path(id) + `/lottery?page=${Math.max(1, Math.floor(page))}&pageSize=${Math.max(1, Math.min(100, Math.floor(pageSize)))}`, auth, contract<TopicLotteryView>((value) => typeof value.enabled === 'boolean' && (!value.enabled || record(value.config) && Array.isArray(value.config.prizes)))) }
  address(id: string, winnerId: string) { return this.client.get<TopicAddressView>(path(id) + '/lottery/winners/' + encodeURIComponent(winnerId) + '/address', auth, contract<TopicAddressView>((value) => record(value.winner) && typeof value.winner.id === 'string')) }
  saveAddress(id: string, winnerId: string, address: TopicAddress, consent: true) {
    return this.client.put<TopicAddressView>(path(id) + '/lottery/winners/' + encodeURIComponent(winnerId) + '/address', { address, consent }, auth).then(contract<TopicAddressView>((value) => record(value.winner) && typeof value.winner.id === 'string'))
  }
}
export const topicActivityV2Api = new TopicActivityV2Api()
