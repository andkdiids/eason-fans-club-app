export type RefreshAuthResponse = {
  accessToken: string
  accessTokenExpiresAt: string
  refreshToken: string
  refreshTokenExpiresAt: string
  user?: import('@/src/types/user').UserSummary
}

export type AuthSessionBridge = {
  /** Identifies the account that owns the refresh token. */
  getSessionId?: () => Promise<string | null>
  getRefreshToken: () => Promise<string | null>
  saveRefreshToken: (refreshToken: string, expectedSessionId?: string | null) => Promise<void | boolean>
  clearRefreshToken: (expectedSessionId?: string | null) => Promise<void | boolean>
  refresh: (refreshToken: string) => Promise<RefreshAuthResponse>
  onSessionExpired?: () => Promise<void> | void
}

export class AuthSessionManager {
  private accessToken: string | null = null
  private sessionEpoch = 0
  private refreshPromise: { epoch: number; promise: Promise<string | null> } | null = null

  constructor(private readonly bridge: AuthSessionBridge) {}

  getAccessToken() {
    return this.accessToken
  }

  setAccessToken(accessToken: string | null) {
    if (this.accessToken !== accessToken) this.sessionEpoch += 1
    this.accessToken = accessToken
  }

  clearAccessToken() {
    if (this.accessToken !== null) this.sessionEpoch += 1
    this.accessToken = null
  }

  /**
   * Refresh once for a group of requests that all failed with the same access
   * token. If another request already installed a newer access token, reuse it
   * instead of consuming the one-time refresh token a second time.
   */
  async refreshIfNeeded(failedAccessToken?: string | null) {
    if (this.accessToken && failedAccessToken && this.accessToken !== failedAccessToken) return this.accessToken
    const epoch = this.sessionEpoch
    if (this.refreshPromise?.epoch === epoch) return this.refreshPromise.promise

    const promise = this.performRefresh(epoch).finally(() => {
      if (this.refreshPromise?.promise === promise) this.refreshPromise = null
    })
    this.refreshPromise = { epoch, promise }
    return promise
  }

  private async performRefresh(epoch: number) {
    const sessionId = await this.bridge.getSessionId?.()
    await this.assertCurrentSession(epoch, sessionId)
    const refreshToken = await this.bridge.getRefreshToken()
    await this.assertCurrentSession(epoch, sessionId)
    if (!refreshToken) return null

    try {
      const response = await this.bridge.refresh(refreshToken)
      if (!isRefreshAuthResponse(response)) throw new SessionProtocolError()
      await this.assertCurrentSession(epoch, sessionId)
      const saved = await this.bridge.saveRefreshToken(response.refreshToken, sessionId)
      if (saved === false) throw new StaleAuthSessionError()
      await this.assertCurrentSession(epoch, sessionId)
      this.accessToken = response.accessToken
      return response.accessToken
    } catch (error) {
      if (error instanceof StaleAuthSessionError) throw error
      if (statusOf(error) === 401 && await this.isCurrentSession(epoch, sessionId)) {
        this.accessToken = null
        const cleared = await this.bridge.clearRefreshToken(sessionId).catch(() => false)
        if (cleared === false || !await this.isCurrentSession(epoch, sessionId)) throw new StaleAuthSessionError()
        await this.bridge.onSessionExpired?.()
      } else if (!await this.isCurrentSession(epoch, sessionId)) {
        throw new StaleAuthSessionError()
      }
      throw error
    }
  }

  private async isCurrentSession(epoch: number, sessionId: string | null | undefined) {
    if (this.sessionEpoch !== epoch) return false
    if (sessionId === undefined || !this.bridge.getSessionId) return true
    return (await this.bridge.getSessionId()) === sessionId
  }

  private async assertCurrentSession(epoch: number, sessionId: string | null | undefined) {
    if (!await this.isCurrentSession(epoch, sessionId)) throw new StaleAuthSessionError()
  }
}

export class StaleAuthSessionError extends Error {
  readonly code = 'STALE_AUTH_SESSION'

  constructor() {
    super('账号已切换，请重新加载页面')
    this.name = 'StaleAuthSessionError'
  }
}

class SessionProtocolError extends Error {
  constructor() {
    super('认证服务返回了无效的令牌响应')
    this.name = 'SessionProtocolError'
  }
}

function statusOf(error: unknown) {
  if (!error || typeof error !== 'object') return undefined
  const status = (error as { status?: unknown }).status
  return typeof status === 'number' ? status : undefined
}

function isRefreshAuthResponse(value: unknown): value is RefreshAuthResponse {
  if (!value || typeof value !== 'object') return false
  const response = value as Record<string, unknown>
  return [
    'accessToken',
    'accessTokenExpiresAt',
    'refreshToken',
    'refreshTokenExpiresAt',
  ].every((key) => typeof response[key] === 'string' && response[key])
}
