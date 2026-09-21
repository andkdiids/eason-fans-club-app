import { ApiError, apiClient, type ApiClient } from '@/src/api/client'
import { env } from '@/src/config/env'
import type {
  ForgetLyricsData,
  ForgetLyricsRange,
  ForgetLyricsSort,
  ListenAnswerResult,
  ListenLeaderboard,
  ListenLobby,
  ListenMode,
  ListenPlayResult,
  ListenSession,
  UnifiedLeaderboard,
} from '@/src/types/entertainment'

export type EntertainmentEnvelope<T> = {
  ok?: boolean
  data?: T
  error?: string | null
  message?: string
  code?: string
}

export function unwrapEntertainmentResponse<T>(payload: EntertainmentEnvelope<T>): T {
  if (payload?.ok === true && payload.data !== undefined) return payload.data
  throw new ApiError(200, payload?.code || 'ENTERTAINMENT_API_ERROR', payload?.error || payload?.message || '娱乐天空请求失败')
}

function query(params: Record<string, string | number | undefined>) {
  const result = Object.entries(params)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')
  return result ? `?${result}` : ''
}

export function makeRequestKey() {
  const random = Math.random().toString(36).slice(2)
  return `mobile-${Date.now().toString(36)}-${random}`
}

export function buildAuthenticatedAudioSource(audioUrl: string, accessToken: string | null, baseUrl = env.apiBaseUrl) {
  if (!audioUrl) throw new ApiError(200, 'AUDIO_URL_MISSING', '服务端未返回可播放音频')
  let uri: string
  try {
    uri = new URL(audioUrl, baseUrl ? `${baseUrl}/` : undefined).toString()
  } catch {
    throw new ApiError(200, 'AUDIO_URL_INVALID', '服务端返回的音频地址无效')
  }
  return {
    uri,
    ...(accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}),
  }
}

export class EntertainmentApi {
  constructor(private readonly client: ApiClient = apiClient) {}

  private async get<T>(path: string) {
    return unwrapEntertainmentResponse(await this.client.get<EntertainmentEnvelope<T>>(path, { authenticated: true }))
  }

  private async post<T>(path: string, body?: unknown) {
    return unwrapEntertainmentResponse(await this.client.post<EntertainmentEnvelope<T>>(path, body, { authenticated: true }))
  }

  lobby() {
    return this.get<ListenLobby>('/api/entertainment/guess-song/sessions')
  }

  startSession(mode: ListenMode, options?: { replacePausedSessionId?: string }) {
    return this.post<{ resumed: boolean; session: ListenSession }>('/api/entertainment/guess-song/sessions', {
      mode,
      clientFlowNonce: makeRequestKey(),
      ...options,
    })
  }

  session(sessionId: string) {
    return this.get<ListenSession>(`/api/entertainment/guess-song/sessions/${encodeURIComponent(sessionId)}`)
  }

  play(session: ListenSession) {
    if (!session.question) throw new ApiError(200, 'QUESTION_MISSING', '当前没有可播放的题目')
    return this.post<ListenPlayResult>(`/api/entertainment/guess-song/sessions/${encodeURIComponent(session.id)}/play`, {
      questionId: session.question.publicId,
      requestKey: makeRequestKey(),
      clientSessionToken: session.clientSessionToken,
    })
  }

  answer(session: ListenSession, answer: { optionKey?: string; answerText?: string; skip?: boolean }) {
    if (!session.question) throw new ApiError(200, 'QUESTION_MISSING', '当前没有可回答的题目')
    return this.post<ListenAnswerResult>(`/api/entertainment/guess-song/sessions/${encodeURIComponent(session.id)}/answer`, {
      questionId: session.question.publicId,
      clientSessionToken: session.clientSessionToken,
      questionAttemptToken: session.question.questionAttemptToken,
      ...answer,
    })
  }

  pause(sessionId: string) {
    return this.post<{ session: ListenSession }>(`/api/entertainment/guess-song/sessions/${encodeURIComponent(sessionId)}/pause`)
  }

  resume(sessionId: string) {
    return this.post<{ session: ListenSession }>(`/api/entertainment/guess-song/sessions/${encodeURIComponent(sessionId)}/resume`)
  }

  abandon(sessionId: string) {
    return this.post<{ id: string; status: 'ABANDONED' }>(`/api/entertainment/guess-song/sessions/${encodeURIComponent(sessionId)}/abandon`)
  }

  search(searchText: string) {
    return this.get<{ candidates: { title: string; artist: string | null; albumTitle: string | null }[] }>(`/api/entertainment/guess-song/search${query({ q: searchText })}`)
  }

  forgetLyrics(range: ForgetLyricsRange, sort: ForgetLyricsSort) {
    return this.get<ForgetLyricsData>(`/api/entertainment/forget-lyrics${query({ range, sort })}`)
  }

  listenLeaderboard(mode: ListenMode, range: 'this-week' | 'this-month' | 'last-month' = 'this-week') {
    return this.get<ListenLeaderboard>(`/api/entertainment/guess-song/leaderboard${query({ mode, range })}`)
  }

  unifiedListenLeaderboard(mode: ListenMode, range: 'this-week' | 'this-month' | 'last-month' = 'this-week') {
    return this.get<UnifiedLeaderboard>(`/api/entertainment/leaderboard${query({ game: 'LISTEN', mode, range })}`)
  }

  audioSource(audioUrl: string) {
    return buildAuthenticatedAudioSource(audioUrl, this.client.getAccessToken())
  }
}

export const entertainmentApi = new EntertainmentApi()
