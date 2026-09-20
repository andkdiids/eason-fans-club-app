import { env } from '@/src/config/env'
import { AuthSessionManager, type AuthSessionBridge } from '@/src/api/session'
import type { ApiErrorPayload } from '@/src/types/api'

export type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  timeoutMs?: number
  accessToken?: string | null
  authenticated?: boolean
  skipRefresh?: boolean
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function parseJsonValue(text: string): unknown {
  if (!text.trim()) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return { message: text.slice(0, 300) }
  }
}

export function normalizeApiErrorPayload(status: number, payload: unknown, requestId?: string) {
  const data = isRecord(payload) ? payload as ApiErrorPayload : {}
  const nestedFormError = data.errors && typeof data.errors.form === 'string' ? data.errors.form : undefined
  const message = data.message || nestedFormError || (status === 401 ? '登录状态已失效，请重新登录' : '请求失败，请稍后重试')
  const code = data.code || (status === 429 ? 'RATE_LIMITED' : `HTTP_${status}`)
  return new ApiError(status, code, message, requestId || data.requestId)
}

function buildUrl(path: string, baseUrl: string | null) {
  if (!baseUrl) {
    throw new ApiError(0, 'API_BASE_URL_MISSING', '尚未配置 API 地址，请先设置 EXPO_PUBLIC_API_BASE_URL')
  }

  try {
    return new URL(path, `${baseUrl}/`).toString()
  } catch {
    throw new ApiError(0, 'API_BASE_URL_INVALID', 'API 地址配置无效')
  }
}

export class ApiClient {
  private sessionManager: AuthSessionManager | null = null

  constructor(private readonly baseUrl: string | null = env.apiBaseUrl) {}

  configureAuthSession(bridge: AuthSessionBridge) {
    this.sessionManager = new AuthSessionManager(bridge)
  }

  setAccessToken(accessToken: string | null) {
    this.sessionManager?.setAccessToken(accessToken)
  }

  clearAccessToken() {
    this.sessionManager?.clearAccessToken()
  }

  getAccessToken() {
    return this.sessionManager?.getAccessToken() || null
  }

  async request<T>(path: string, options: ApiRequestOptions = {}) {
    const accessToken = options.accessToken !== undefined
      ? options.accessToken
      : this.sessionManager?.getAccessToken() || null
    const requiresAuth = options.authenticated === true || options.accessToken !== undefined

    try {
      return await this.requestOnce<T>(path, options, accessToken)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || !requiresAuth || options.skipRefresh) throw error
      const refreshedAccessToken = await this.sessionManager?.refreshIfNeeded(accessToken)
      if (!refreshedAccessToken) throw error
      return this.requestOnce<T>(path, { ...options, skipRefresh: true }, refreshedAccessToken)
    }
  }

  private async requestOnce<T>(path: string, options: ApiRequestOptions, accessToken: string | null) {
    const url = buildUrl(path, this.baseUrl)
    const controller = new AbortController()
    const timeoutMs = options.timeoutMs ?? 12_000
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...options.headers,
    }

    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`

    try {
      const response = await fetch(url, {
        method: options.method || 'GET',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        credentials: 'omit',
        signal: controller.signal,
      })
      const requestId = response.headers.get('x-request-id') || response.headers.get('x-requestid') || undefined
      const payload = parseJsonValue(await response.text())

      if (!response.ok) throw normalizeApiErrorPayload(response.status, payload, requestId)
      return payload as T
    } catch (error) {
      if (error instanceof ApiError) throw error
      if (controller.signal.aborted) throw new ApiError(0, 'TIMEOUT', '请求超时，请检查网络后重试')
      throw new ApiError(0, 'NETWORK_ERROR', '网络连接失败，请检查网络后重试')
    } finally {
      clearTimeout(timeoutId)
    }
  }

  get<T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'GET' })
  }

  post<T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'POST', body })
  }
}

export const apiClient = new ApiClient()
