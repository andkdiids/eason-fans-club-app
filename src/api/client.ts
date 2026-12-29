import { env } from '@/src/config/env'
import { AuthSessionManager, StaleAuthSessionError, type AuthSessionBridge } from '@/src/api/session'
import { isQaDiagnosticsEnabled, logQaDiagnostic } from '@/src/lib/qa-diagnostics'
import type { ApiErrorPayload } from '@/src/types/api'

export type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Server-verified voice bytes; only permitted on the dedicated authenticated upload route. */
  rawVoiceBody?: ArrayBuffer
  rawVoiceMime?: 'audio/mp4'|'audio/wav'
  headers?: Record<string, string>
  timeoutMs?: number
  accessToken?: string | null
  authenticated?: boolean
  skipRefresh?: boolean
  betaToken?: string | null
  betaInstallationId?: string | null
  /** Optional local observer; never changes the wire request. */
  onResponseStatus?: (status: number) => void
}

export type ApiAuthRetryDiagnostic = {
  initialStatus: number
  refreshAttempted: true
  retryTokenPresent: boolean
  retryStatus?: number
}

export type ApiErrorCategory =
  | 'NETWORK_ERROR'
  | 'DNS_ERROR'
  | 'TLS_ERROR'
  | 'TIMEOUT'
  | 'AUTH_ERROR'
  | 'SERVER_ERROR'
  | 'HTTP_ERROR'
  | 'JSON_PARSE_ERROR'
  | 'API_CONTRACT_ERROR'
  | 'CONFIGURATION_ERROR'

export type ApiResponseParser<T> = (payload: unknown) => T
export type BetaAccessBridge = {
  getCredential: () => string | null
  getInstallationId: () => string | null
  onBetaRequired?: (code: string) => void
}

const MOBILE_CLIENT_HEADER = 'X-ECFC-Client'
const MOBILE_VERSION_HEADER = 'X-ECFC-App-Version'
const BETA_TOKEN_HEADER = 'X-ECFC-Beta-Token'
const BETA_INSTALLATION_HEADER = 'X-ECFC-Beta-Installation-Id'
const MOBILE_CLIENT = 'android'
const MOBILE_APP_VERSION = '1.0.0-beta.6'
const BETA_FAILURE_CODES = new Set(['BETA_REQUIRED', 'BETA_REVOKED', 'BETA_EXPIRED', 'BETA_CREDENTIAL_INVALID'])
const BETA_ACCESS_ENDPOINTS = new Set(['/api/mobile/config', '/api/mobile/beta/activate', '/api/mobile/beta/verify'])
const SESSION_AUTH_FAILURE_CODES = new Set([
  'UNAUTHENTICATED',
  'AUTH_REQUIRED',
  'INVALID_REFRESH_TOKEN',
  'ACCESS_TOKEN_INVALID',
  'ACCESS_TOKEN_EXPIRED',
  'SESSION_EXPIRED',
  'AUTH_SESSION_EXPIRED',
])

export function isSessionAuthenticationFailure(status: number, code: string) {
  return status === 401 && SESSION_AUTH_FAILURE_CODES.has(code.toUpperCase())
}

export function isSessionAuthenticationError(error: unknown): boolean {
  return error instanceof ApiError && isSessionAuthenticationFailure(error.status, error.code)
}

function isFormDataBody(value: unknown): value is FormData {
  return typeof FormData !== 'undefined' && value instanceof FormData
}

function isDevelopmentBuild() {
  return typeof __DEV__ !== 'undefined' && __DEV__
}

function safeDiagnosticText(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return message
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/(authorization|cookie|password|token|secret)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .slice(0, 300)
}

function isPostLikeEndpoint(path: string) {
  return /\/api\/posts\/[^/?]+\/like(?:\?|$)/.test(path)
}

const AUTH_MATRIX_ENDPOINTS = new Set([
  'GET /api/material-redemptions',
  'POST /api/feedback',
  'POST /api/uploads/feedback-image',
  'GET /api/friends/activity',
])

function isAuthMatrixEndpoint(method: string, path: string) {
  return AUTH_MATRIX_ENDPOINTS.has(`${method} ${path.split('?', 1)[0]}`)
}

function maskTokenPrefix(token: string | null) {
  return token ? `${token.slice(0, 2)}***` : 'NONE'
}

function safeResponseText(value: unknown) {
  if (typeof value !== 'string') return undefined
  return value
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/(authorization|cookie|password|token|secret)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .slice(0, 240)
}

function inferApiErrorCategory(status: number, code: string): ApiErrorCategory {
  if (['TIMEOUT', 'DNS_ERROR', 'TLS_ERROR', 'NETWORK_ERROR', 'JSON_PARSE_ERROR'].includes(code)) return code as ApiErrorCategory
  if (code.includes('CONTRACT') || code.endsWith('_INVALID_RESPONSE') || code === 'MOBILE_CONFIG_INVALID') return 'API_CONTRACT_ERROR'
  if (code === 'API_BASE_URL_MISSING' || code === 'API_BASE_URL_INVALID') return 'CONFIGURATION_ERROR'
  if (status === 401 || status === 403) return 'AUTH_ERROR'
  if (status >= 500) return 'SERVER_ERROR'
  return 'HTTP_ERROR'
}

export function classifyTransportError(error: unknown): ApiErrorCategory {
  const message = safeDiagnosticText(error)
  if (/ENOTFOUND|EAI_AGAIN|EAI_NONAME|UnknownHostException|Unable to resolve host|getaddrinfo|DNS/i.test(message)) return 'DNS_ERROR'
  if (/SSL|TLS|CERTIFICATE|CERT_PATH|CertPath|handshake|trust anchor|peer not authenticated/i.test(message)) return 'TLS_ERROR'
  return 'NETWORK_ERROR'
}

const technicalUserMessagePattern = /(?:\b(?:api|http(?:\s|_)\d{3}|server|client|database|db|prisma|payload|request|response|route|endpoint|token|jwt|session|versioncode|debug|development|production|fallback|mock|cache|localstorage|asyncstorage|json|stack trace|unmatched route)\b|服务端|服务器|客户端|数据库|接口|字段|缓存|接口返回|请求失败|网络请求失败|network request failed|fetch failed|ecfc:\/\/|\/api\/|\{\s*["']|\bat\s+[\w.$<>]+\s*\()/iu

function safeApiErrorMessage(status: number, code: string, rawMessage: string) {
  const message = rawMessage.trim()
  if (isSessionAuthenticationFailure(status, code)) return '登录状态已失效，请重新登录'
  if (status === 0 || ['NETWORK_ERROR', 'DNS_ERROR', 'TLS_ERROR', 'TIMEOUT'].includes(code)) {
    return '网络连接异常，请检查网络后重试'
  }
  if (status >= 500 || code.includes('CONTRACT') || code.includes('INVALID_RESPONSE')) {
    return '暂时无法完成，请稍后重试'
  }
  if (!message || technicalUserMessagePattern.test(message) || !/[\u3400-\u9fff]/u.test(message)) {
    return status === 403 ? '当前账号暂不具备此操作权限' : '操作未完成，请稍后重试'
  }
  return message.slice(0, 160)
}

/** Safe copy for UI state. Raw diagnostics remain available on ApiError.rawMessage. */
export function getUserFacingErrorMessage(error: unknown, fallback: string) {
  if (isDevelopmentBuild() && error instanceof Error) {
    const diagnostic = error instanceof ApiError
      ? { name: error.name, status: error.status, code: error.code, category: error.category, requestId: error.requestId, message: safeDiagnosticText(error.rawMessage), stack: safeDiagnosticText(error.stack || '') }
      : { name: error.name, message: safeDiagnosticText(error.message), stack: safeDiagnosticText(error.stack || '') }
    console.warn('[ECFC] Operation failed', diagnostic)
  }
  if (error instanceof ApiError) return error.message || fallback
  return fallback
}

function betaAccessEndpoint(path: string) {
  const normalizedPath = path.split('?', 1)[0] || ''
  return BETA_ACCESS_ENDPOINTS.has(normalizedPath) ? normalizedPath : null
}

function safeResponseCode(value: unknown) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : undefined
}

function safeContentType(value: string | null) {
  const contentType = value?.split(';', 1)[0]?.trim()
  return contentType && /^[A-Za-z0-9.+/-]{1,80}$/.test(contentType) ? contentType : null
}
function logDevelopmentDiagnostic(event: string, details: Record<string, unknown>) {
  if (!isDevelopmentBuild()) return
  console.log('[API]', { event, ...details })
}

function logBetaAccessDiagnostic(
  endpoint: string,
  method: string,
  status: number,
  category: ApiErrorCategory | 'NONE',
  contentType: string | null,
  responseErrorCode?: string,
) {
  logDevelopmentDiagnostic('BETA ACCESS RESPONSE', {
    endpoint,
    method,
    status,
    errorCategory: category,
    responseContentType: contentType,
    responseErrorCode,
  })
}
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string
  readonly category: ApiErrorCategory
  readonly rawMessage: string
  requestTokenPresent?: boolean
  authRetryDiagnostic?: ApiAuthRetryDiagnostic

  constructor(status: number, code: string, message: string, requestId?: string, category?: ApiErrorCategory) {
    const rawMessage = typeof message === 'string' ? message : String(message)
    super(safeApiErrorMessage(status, code, rawMessage))
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
    this.category = category || inferApiErrorCategory(status, code)
    this.rawMessage = rawMessage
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
    return { __ecfcJsonParseError: true, message: text.slice(0, 300) }
  }
}

function isEcenterPreferencesRequest(path: string) {
  return path.split('?', 1)[0] === '/api/users/me/e-center-preferences'
}

function isGrowthOverviewRequest(path: string, method: string) {
  return method === 'GET' && path.split('?', 1)[0] === '/api/growth'
}

function growthHttpErrorClass(status: number, parseFailed: boolean) {
  if (parseFailed) return 'PARSE_ERROR'
  if (status === 401 || status === 403) return 'AUTH_ERROR'
  if (status >= 500) return 'SERVER_ERROR'
  return 'UNKNOWN_ERROR'
}

function ecenterHttpCategory(status: number) {
  if (status === 401 || status === 403) return 'AUTH_ERROR'
  if (status >= 500) return 'SERVER_ERROR'
  return status >= 200 && status < 300 ? 'SUCCESS' : 'UNKNOWN'
}

export function normalizeApiErrorPayload(status: number, payload: unknown, requestId?: string) {
  const data = isRecord(payload) ? payload as ApiErrorPayload : {}
  const code = data.code || (status === 429 ? 'RATE_LIMITED' : `HTTP_${status}`)
  const nestedFormError = data.errors && typeof data.errors.form === 'string' ? data.errors.form : undefined
  const message = data.message || nestedFormError || (isSessionAuthenticationFailure(status, code) ? '登录状态已失效，请重新登录' : '操作未完成，请稍后重试')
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
  private betaAccessBridge: BetaAccessBridge | null = null
  private authGeneration = 0
  private readonly activeSessionControllers = new Set<AbortController>()

  constructor(private readonly baseUrl: string | null = env.apiBaseUrl) {}

  configureAuthSession(bridge: AuthSessionBridge) {
    this.sessionManager = new AuthSessionManager(bridge)
  }

  configureBetaAccess(bridge: BetaAccessBridge) {
    this.betaAccessBridge = bridge
  }

  setAccessToken(accessToken: string | null) {
    if (this.sessionManager?.getAccessToken() !== accessToken) this.invalidateActiveSessionRequests()
    this.sessionManager?.setAccessToken(accessToken)
  }

  clearAccessToken() {
    if (this.sessionManager?.getAccessToken()) this.invalidateActiveSessionRequests()
    this.sessionManager?.clearAccessToken()
  }

  private invalidateActiveSessionRequests() {
    this.authGeneration += 1
    for (const controller of this.activeSessionControllers) controller.abort()
    this.activeSessionControllers.clear()
  }

  getSessionGeneration() {
    return this.authGeneration
  }

  getAccessToken() {
    return this.sessionManager?.getAccessToken() || null
  }

  /** Only attach these headers after validating an exact first-party protected media URL. */
  getProtectedMediaHeaders(): Record<string, string> {
    const headers: Record<string, string> = { [MOBILE_CLIENT_HEADER]: MOBILE_CLIENT, [MOBILE_VERSION_HEADER]: '1.0.0-beta.23' }
    const credential = this.betaAccessBridge?.getCredential()
    const installation = this.betaAccessBridge?.getInstallationId()
    if (credential) headers[BETA_TOKEN_HEADER] = credential
    if (installation) headers[BETA_INSTALLATION_HEADER] = installation
    return headers
  }

  async request<T>(path: string, options: ApiRequestOptions = {}, parseResponse?: ApiResponseParser<T>) {
    if(options.rawVoiceMime!==undefined&&(!options.rawVoiceBody||!['audio/mp4','audio/wav'].includes(options.rawVoiceMime)||options.rawVoiceMime==='audio/wav'&&(!path.includes('effectId=')||!path.includes('effectVersion=')||!path.includes('sourceMs='))))throw new ApiError(400,'VOICE_UPLOAD_REQUEST_INVALID','語音上傳資料無效')
    if(options.rawVoiceBody!==undefined&&(!/^\/api\/voice-comment\/upload\?/.test(path)||options.method!=='POST'||options.authenticated!==true||options.body!==undefined||!(options.rawVoiceBody instanceof ArrayBuffer)||options.rawVoiceBody.byteLength<1||options.rawVoiceBody.byteLength>5*1024*1024))throw new ApiError(400,'VOICE_UPLOAD_REQUEST_INVALID','語音上傳資料無效')
    const authGeneration = this.authGeneration
    const accessToken = options.accessToken !== undefined
      ? options.accessToken
      : this.sessionManager?.getAccessToken() || null
    const requiresAuth = options.authenticated === true || (options.accessToken !== undefined && options.accessToken !== null)
    const belongsToActiveSession = options.accessToken === undefined && accessToken !== null

    try {
      return await this.requestOnce<T>(path, options, accessToken, parseResponse)
    } catch (error) {
      if (error instanceof ApiError) error.requestTokenPresent = Boolean(accessToken)
      if (belongsToActiveSession && authGeneration !== this.authGeneration) {
        throw new ApiError(0, 'STALE_AUTH_SESSION', '账号已切换，请重新加载页面')
      }
      if (!(error instanceof ApiError) || !isSessionAuthenticationFailure(error.status, error.code) || !requiresAuth || options.skipRefresh) throw error
      const likeEndpoint = isPostLikeEndpoint(path)
      if (likeEndpoint && isQaDiagnosticsEnabled()) {
        logQaDiagnostic('POST LIKE AUTH REFRESH START', { method: options.method || 'GET', endpoint: buildUrl(path, this.baseUrl), authenticated: requiresAuth, accessTokenPresent: Boolean(accessToken), tokenLength: accessToken?.length ?? 0, refreshAttempted: true, retryAttempted: false, status: error.status, responseCode: error.code, responseMessage: safeResponseText(error.message), requestId: error.requestId })
      }
      let refreshedAccessToken: string | null | undefined
      try {
        refreshedAccessToken = await this.sessionManager?.refreshIfNeeded(accessToken)
      } catch (refreshError) {
        if (belongsToActiveSession && authGeneration !== this.authGeneration || refreshError instanceof StaleAuthSessionError) {
          throw new ApiError(0, 'STALE_AUTH_SESSION', '账号已切换，请重新加载页面')
        }
        if (refreshError instanceof ApiError) {
          refreshError.requestTokenPresent = Boolean(accessToken)
          refreshError.authRetryDiagnostic = {
            initialStatus: error.status,
            refreshAttempted: true,
            retryTokenPresent: false,
          }
        }
        if (likeEndpoint && isQaDiagnosticsEnabled()) {
          logQaDiagnostic('POST LIKE AUTH REFRESH FAILED', { method: options.method || 'GET', endpoint: buildUrl(path, this.baseUrl), authenticated: requiresAuth, accessTokenPresent: Boolean(accessToken), tokenLength: accessToken?.length ?? 0, refreshAttempted: true, retryAttempted: false, status: refreshError instanceof ApiError ? refreshError.status : undefined, responseCode: refreshError instanceof ApiError ? refreshError.code : undefined, responseMessage: safeResponseText(refreshError instanceof Error ? refreshError.message : undefined), requestId: refreshError instanceof ApiError ? refreshError.requestId : undefined })
        }
        throw refreshError
      }
      if (belongsToActiveSession && authGeneration !== this.authGeneration) {
        throw new ApiError(0, 'STALE_AUTH_SESSION', '账号已切换，请重新加载页面')
      }
      if (!refreshedAccessToken) {
        error.authRetryDiagnostic = {
          initialStatus: error.status,
          refreshAttempted: true,
          retryTokenPresent: false,
        }
        if (likeEndpoint && isQaDiagnosticsEnabled()) {
          logQaDiagnostic('POST LIKE AUTH REFRESH EMPTY', { method: options.method || 'GET', endpoint: buildUrl(path, this.baseUrl), authenticated: requiresAuth, accessTokenPresent: Boolean(accessToken), tokenLength: accessToken?.length ?? 0, refreshAttempted: true, retryAttempted: false, status: error.status, responseCode: error.code, responseMessage: safeResponseText(error.message), requestId: error.requestId })
        }
        throw error
      }
      if (likeEndpoint && isQaDiagnosticsEnabled()) {
        logQaDiagnostic('POST LIKE AUTH RETRY', { method: options.method || 'GET', endpoint: buildUrl(path, this.baseUrl), authenticated: requiresAuth, accessTokenPresent: true, tokenLength: refreshedAccessToken.length, refreshAttempted: true, retryAttempted: true })
      }
      try {
        return await this.requestOnce<T>(path, { ...options, skipRefresh: true }, refreshedAccessToken, parseResponse)
      } catch (retryError) {
        if (retryError instanceof ApiError) {
          retryError.requestTokenPresent = Boolean(accessToken)
          retryError.authRetryDiagnostic = {
            initialStatus: error.status,
            refreshAttempted: true,
            retryTokenPresent: true,
            retryStatus: retryError.status,
          }
        }
        throw retryError
      }
    }
  }

  private async requestOnce<T>(path: string, options: ApiRequestOptions, accessToken: string | null, parseResponse?: ApiResponseParser<T>) {
    const url = buildUrl(path, this.baseUrl)
    const betaEndpoint = betaAccessEndpoint(path)
    const controller = new AbortController()
    const belongsToActiveSession = options.accessToken === undefined && accessToken !== null
    const requestAuthGeneration = this.authGeneration
    if (belongsToActiveSession) this.activeSessionControllers.add(controller)
    const timeoutMs = options.timeoutMs ?? 12_000
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
    const headers: Record<string, string> = {
      Accept: 'application/json',
      [MOBILE_CLIENT_HEADER]: MOBILE_CLIENT,
      [MOBILE_VERSION_HEADER]: MOBILE_APP_VERSION,
      ...options.headers,
    }

    const betaToken = options.betaToken !== undefined ? options.betaToken : this.betaAccessBridge?.getCredential() || null
    const betaInstallationId = options.betaInstallationId !== undefined ? options.betaInstallationId : this.betaAccessBridge?.getInstallationId() || null
    if (betaToken) headers[BETA_TOKEN_HEADER] = betaToken
    if (betaInstallationId) headers[BETA_INSTALLATION_HEADER] = betaInstallationId

    const multipartBody = isFormDataBody(options.body) ? options.body : undefined
    const multipart = Boolean(multipartBody)
    const requestBody: BodyInit | undefined = options.rawVoiceBody ?? multipartBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body))
    if (options.rawVoiceBody) headers['Content-Type'] = options.rawVoiceMime ?? 'audio/mp4'
    else if (options.body !== undefined && !multipart) headers['Content-Type'] = 'application/json'
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`

    // Inspect and send the exact normalized header collection Fetch receives.
    const requestHeaders = new Headers(headers)
    if (accessToken) requestHeaders.set('Authorization', `Bearer ${accessToken}`)

    const method = options.method || 'GET'
    const bodyType = options.rawVoiceBody ? 'raw-voice' : multipart ? 'FormData' : options.body === undefined ? 'none' : 'json'
    const contentType = requestHeaders.get('content-type') || (multipart ? 'auto' : bodyType === 'json' ? 'application/json' : 'none')
    const authorization = requestHeaders.get('authorization')
    const authMode = authorization?.toLowerCase().startsWith('bearer ') ? 'BEARER' : 'NONE'
    const authMatrixRequest = {
      REQUEST_URL: url,
      HTTP_METHOD: method,
      AUTH_HELPER: 'ApiClient.requestOnce',
      AUTH_HEADER_PRESENT: authorization ? 'YES' : 'NO',
      AUTH_SCHEME: authMode,
      TOKEN_SOURCE: !accessToken
        ? 'NONE'
        : options.accessToken !== undefined
          ? 'EXPLICIT_ACCESS_TOKEN'
          : options.skipRefresh
            ? 'ACTIVE_ACCOUNT_REFRESH_RETRY'
            : 'AUTH_PROVIDER_ACTIVE_ACCOUNT_MEMORY',
      TOKEN_PRESENT: accessToken ? 'YES' : 'NO',
      TOKEN_LENGTH: accessToken?.length ?? 0,
      TOKEN_PREFIX_MASKED: maskTokenPrefix(accessToken),
      TOKEN_REFRESH_ATTEMPTED: options.skipRefresh ? 'YES' : 'NO',
    }
    const growthOverviewRequest = isGrowthOverviewRequest(path, method)
    const startedAt = Date.now()
    const diagnostic = {
      method,
      path,
      url,
      endpoint: url,
      authenticated: options.authenticated === true || options.accessToken !== undefined,
      tokenPresent: Boolean(accessToken),
      retryAfterRefresh: options.skipRefresh === true,
      contentType,
      hasAuth: Boolean(accessToken),
      bodyType,
      timeoutMs,
    }
    logDevelopmentDiagnostic('REQUEST', diagnostic)
    if (isAuthMatrixEndpoint(method, path)) logQaDiagnostic('AUTH REQUEST MATRIX', authMatrixRequest)
    const likeDiagnostic = {
      method,
      endpoint: url,
      authenticated: diagnostic.authenticated,
      accessTokenPresent: Boolean(accessToken),
      tokenLength: accessToken?.length ?? 0,
      authorizationHeaderPresent: Boolean(authorization),
      authorizationScheme: authorization?.split(/\s+/, 1)[0] || null,
      refreshAttempted: options.skipRefresh === true,
      retryAttempted: options.skipRefresh === true,
    }
    if (isPostLikeEndpoint(path) && isQaDiagnosticsEnabled()) logQaDiagnostic('POST LIKE WIRE REQUEST', likeDiagnostic)
    if (growthOverviewRequest) logQaDiagnostic('ACTIVE LOAD REQUEST', {
      endpoint: '/api/growth',
      method,
      authMode,
      authTokenPresent: Boolean(accessToken),
      retryAfterRefresh: options.skipRefresh === true,
      credentialsMode: 'OMIT',
    })

    try {
      const response = await fetch(url, {
        method,
        headers: requestHeaders,
        body: requestBody,
        credentials: 'omit',
        signal: controller.signal,
      })
      try { options.onResponseStatus?.(response.status) } catch { /* Diagnostic observers must not break requests. */ }
      const requestId = response.headers.get('x-request-id') || response.headers.get('x-requestid') || undefined
      const responseContentType = safeContentType(response.headers.get('content-type'))
      const payload = parseJsonValue(await response.text())
      if (isAuthMatrixEndpoint(method, path)) {
        const responseBody = isRecord(payload) ? payload : {}
        logQaDiagnostic('AUTH RESPONSE MATRIX', {
          ...authMatrixRequest,
          HTTP_STATUS: response.status,
          SERVER_ERROR_CODE: safeResponseCode(responseBody.code) || (response.ok ? 'NONE' : `HTTP_${response.status}`),
        })
      }
      const ecenterRequest = isEcenterPreferencesRequest(path)
      const parseFailed = isRecord(payload) && payload.__ecfcJsonParseError === true
      if (ecenterRequest) {
        const responseBody = isRecord(payload) ? payload : {}
        logQaDiagnostic(options.method === 'GET' || !options.method ? 'ECENTER LOAD' : 'ECENTER PREFERENCE UPDATE', {
          endpoint: url,
          method,
          status: response.status,
          authMode,
          authTokenPresent: Boolean(accessToken),
          credentialsMode: 'OMIT',
          responseCategory: response.ok ? (parseFailed ? 'PARSE_ERROR' : 'SUCCESS') : ecenterHttpCategory(response.status),
          responseCode: safeResponseText(responseBody.code),
          requestId,
          retryAfterRefresh: options.skipRefresh === true,
          durationMs: Date.now() - startedAt,
        })
      }
      if (growthOverviewRequest) logQaDiagnostic('ACTIVE LOAD RESPONSE', {
        endpoint: '/api/growth',
        method,
        status: response.status,
        authMode,
        authTokenPresent: Boolean(accessToken),
        retryAfterRefresh: options.skipRefresh === true,
        errorClass: response.ok ? (parseFailed ? 'PARSE_ERROR' : 'NONE') : growthHttpErrorClass(response.status, parseFailed),
        durationMs: Date.now() - startedAt,
      })
      logDevelopmentDiagnostic('HTTP RESPONSE', {
        ...diagnostic,
        status: response.status,
        durationMs: Date.now() - startedAt,
      })
      if (isPostLikeEndpoint(path) && isQaDiagnosticsEnabled()) {
        const body = isRecord(payload) ? payload : {}
        logQaDiagnostic('POST LIKE WIRE RESPONSE', {
          ...likeDiagnostic,
          status: response.status,
          responseCode: typeof body.code === 'string' ? safeResponseText(body.code) : undefined,
          responseMessage: safeResponseText(typeof body.message === 'string' ? body.message : undefined),
          requestId: requestId || (typeof body.requestId === 'string' ? safeResponseText(body.requestId) : undefined),
          durationMs: Date.now() - startedAt,
        })
      }

      if (!response.ok) {
        const apiError = normalizeApiErrorPayload(response.status, payload, requestId)
        if (betaEndpoint) logBetaAccessDiagnostic(betaEndpoint, method, response.status, apiError.category, responseContentType, safeResponseCode(apiError.code))
        if (BETA_FAILURE_CODES.has(apiError.code)) this.betaAccessBridge?.onBetaRequired?.(apiError.code)
        throw apiError
      }
      if (ecenterRequest && parseFailed) {
        throw new ApiError(502, 'PARSE_ERROR', 'E院中心接口返回内容无法解析', requestId)
      }
      if (betaEndpoint && parseFailed) {
        const apiError = new ApiError(502, 'JSON_PARSE_ERROR', '内测验证服务返回内容无法解析', requestId, 'JSON_PARSE_ERROR')
        logBetaAccessDiagnostic(betaEndpoint, method, response.status, apiError.category, responseContentType, apiError.code)
        throw apiError
      }
      let parsed: T
      try {
        parsed = parseResponse ? parseResponse(payload) : payload as T
      } catch (error) {
        if (!betaEndpoint) throw error
        const apiError = error instanceof ApiError
          ? error
          : new ApiError(502, 'API_CONTRACT_ERROR', '内测验证服务返回的数据无法确认', requestId, 'API_CONTRACT_ERROR')
        logBetaAccessDiagnostic(betaEndpoint, method, response.status, apiError.category, responseContentType, safeResponseCode(apiError.code))
        throw apiError
      }
      if (betaEndpoint) logBetaAccessDiagnostic(betaEndpoint, method, response.status, 'NONE', responseContentType)
      // An already-resolved fetch/body read may complete after AbortController
      // was signaled. Never deliver an old account's successful payload.
      if (belongsToActiveSession && requestAuthGeneration !== this.authGeneration) {
        throw new ApiError(0, 'STALE_AUTH_SESSION', '账号已切换，请重新加载页面')
      }
      return parsed
    } catch (error) {
      if (belongsToActiveSession && requestAuthGeneration !== this.authGeneration) {
        throw new ApiError(0, 'STALE_AUTH_SESSION', '账号已切换，请重新加载页面')
      }
      if (error instanceof ApiError) throw error
      const durationMs = Date.now() - startedAt
      if (isEcenterPreferencesRequest(path)) {
        logQaDiagnostic(options.method === 'GET' || !options.method ? 'ECENTER LOAD' : 'ECENTER PREFERENCE UPDATE', {
          endpoint: '/api/users/me/e-center-preferences',
          method,
          authMode,
          authTokenPresent: Boolean(accessToken),
          credentialsMode: 'OMIT',
          responseCategory: 'NETWORK_ERROR',
          durationMs,
          errorName: error instanceof Error ? error.name : 'UNKNOWN_ERROR',
        })
      }
      if (growthOverviewRequest) logQaDiagnostic('ACTIVE LOAD RESPONSE', {
        endpoint: '/api/growth',
        method,
        status: 0,
        authMode,
        authTokenPresent: Boolean(accessToken),
        retryAfterRefresh: options.skipRefresh === true,
        errorClass: 'NETWORK_ERROR',
        durationMs,
        errorName: error instanceof Error ? error.name : 'UNKNOWN_ERROR',
      })
      if (controller.signal.aborted) {
        if (isAuthMatrixEndpoint(method, path)) {
          logQaDiagnostic('AUTH RESPONSE MATRIX', {
            ...authMatrixRequest,
            HTTP_STATUS: 'NETWORK_ERROR',
            SERVER_ERROR_CODE: 'TIMEOUT',
          })
        }
        logDevelopmentDiagnostic('NETWORK LEVEL FAILURE', {
          ...diagnostic,
          durationMs,
          errorName: 'AbortError',
          errorMessage: '请求超时',
        })
        if (betaEndpoint) logBetaAccessDiagnostic(betaEndpoint, method, 0, 'TIMEOUT', null, 'TIMEOUT')
        throw new ApiError(0, 'TIMEOUT', '请求超时，请检查网络后重试', undefined, 'TIMEOUT')
      }
      const category = classifyTransportError(error)
      if (isAuthMatrixEndpoint(method, path)) {
        logQaDiagnostic('AUTH RESPONSE MATRIX', {
          ...authMatrixRequest,
          HTTP_STATUS: 'NETWORK_ERROR',
          SERVER_ERROR_CODE: category,
        })
      }
      logDevelopmentDiagnostic('NETWORK LEVEL FAILURE', {
        ...diagnostic,
        durationMs,
        category,
        errorName: error instanceof Error ? error.name : 'UNKNOWN_ERROR',
        errorMessage: safeDiagnosticText(error),
      })
      if (betaEndpoint) logBetaAccessDiagnostic(betaEndpoint, method, 0, category, null, category)
      throw new ApiError(0, category, '网络连接失败，请检查网络后重试', undefined, category)
    } finally {
      clearTimeout(timeoutId)
      this.activeSessionControllers.delete(controller)
    }
  }

  get<T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>, parseResponse?: ApiResponseParser<T>) {
    return this.request<T>(path, { ...options, method: 'GET' }, parseResponse)
  }

  post<T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>, parseResponse?: ApiResponseParser<T>) {
    return this.request<T>(path, { ...options, method: 'POST', body }, parseResponse)
  }

  put<T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'PUT', body })
  }

  patch<T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'PATCH', body })
  }

  delete<T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) {
    return this.request<T>(path, { ...options, method: 'DELETE' })
  }
}

export const apiClient = new ApiClient()
