export type RefreshAuthResponse = {
  accessToken: string
  accessTokenExpiresAt: string
  refreshToken: string
  refreshTokenExpiresAt: string
}

export type AuthSessionBridge = {
  getRefreshToken: () => Promise<string | null>
  saveRefreshToken: (refreshToken: string) => Promise<void>
  clearRefreshToken: () => Promise<void>
  refresh: (refreshToken: string) => Promise<RefreshAuthResponse>
  onSessionExpired?: () => Promise<void> | void
}

export class AuthSessionManager {
  private accessToken: string | null = null
  private refreshPromise: Promise<string | null> | null = null

  constructor(private readonly bridge: AuthSessionBridge) {}

  getAccessToken() {
    return this.accessToken
  }

  setAccessToken(accessToken: string | null) {
    this.accessToken = accessToken
  }

  clearAccessToken() {
    this.accessToken = null
  }

  /**
   * Refresh once for a group of requests that all failed with the same access
   * token. If another request already installed a newer access token, reuse it
   * instead of consuming the one-time refresh token a second time.
   */
  async refreshIfNeeded(failedAccessToken?: string | null) {
    if (this.accessToken && failedAccessToken && this.accessToken !== failedAccessToken) return this.accessToken
    if (this.refreshPromise) return this.refreshPromise

    this.refreshPromise = this.performRefresh().finally(() => {
      this.refreshPromise = null
    })
    return this.refreshPromise
  }

  private async performRefresh() {
    const refreshToken = await this.bridge.getRefreshToken()
    if (!refreshToken) return null

    try {
      const response = await this.bridge.refresh(refreshToken)
      if (!isRefreshAuthResponse(response)) throw new SessionProtocolError()
      await this.bridge.saveRefreshToken(response.refreshToken)
      this.accessToken = response.accessToken
      return response.accessToken
    } catch (error) {
      if (statusOf(error) === 401) {
        this.accessToken = null
        await this.bridge.clearRefreshToken().catch(() => undefined)
        await this.bridge.onSessionExpired?.()
      }
      throw error
    }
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
