import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { ApiError, apiClient } from '@/src/api/client'
import { getCurrentUser, login, logout, refresh, type AuthResponse } from '@/src/api/auth'
import { authStorage } from '@/src/auth/storage'
import type { AuthContextValue, AuthStatus, LoginInput } from '@/src/auth/types'
import type { UserSummary } from '@/src/types/user'

const AuthContext = createContext<AuthContextValue | null>(null)

function statusMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return '账号或密码错误，请检查后重试'
    if (error.status === 429) return '操作过于频繁，请稍后再试'
    if (error.status >= 500) return '认证服务暂时不可用，请稍后再试'
    return error.message
  }
  return '网络连接失败，请检查网络后重试'
}

function isTransientAuthError(error: unknown) {
  return error instanceof ApiError && (error.status === 0 || error.status >= 500)
}

function unauthorizedError() {
  return new ApiError(401, 'UNAUTHENTICATED', '登录状态已失效，请重新登录')
}

async function saveAuthResponse(response: AuthResponse) {
  await authStorage.setRefreshToken(response.refreshToken)
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>('booting')
  const [authReady, setAuthReady] = useState(false)
  const [user, setUser] = useState<UserSummary | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSessionExpired = useCallback(async () => {
    await authStorage.deleteRefreshToken().catch(() => undefined)
    apiClient.clearAccessToken()
    setUser(null)
    setErrorMessage('登录状态已失效，请重新登录')
    setAuthReady(true)
    setStatus('unauthenticated')
  }, [])

  useEffect(() => {
    apiClient.configureAuthSession({
      getRefreshToken: authStorage.getRefreshToken,
      saveRefreshToken: authStorage.setRefreshToken,
      clearRefreshToken: authStorage.deleteRefreshToken,
      refresh,
      onSessionExpired: handleSessionExpired,
    })
  }, [handleSessionExpired])

  const restore = useCallback(async () => {
    setAuthReady(false)
    setStatus('restoring')
    setErrorMessage(null)

    let storedRefreshToken: string | null = null
    try {
      storedRefreshToken = await authStorage.getRefreshToken()
    } catch (error) {
      setErrorMessage(statusMessage(error))
      setAuthReady(true)
      setStatus('network-error')
      return
    }

    if (!storedRefreshToken) {
      apiClient.clearAccessToken()
      setUser(null)
      setAuthReady(true)
      setStatus('unauthenticated')
      return
    }

    try {
      const response = await refresh(storedRefreshToken)
      await authStorage.setRefreshToken(response.refreshToken)
      apiClient.setAccessToken(response.accessToken)

      const me = await getCurrentUser()
      if (!me.user) throw unauthorizedError()
      setUser(me.user)
      setAuthReady(true)
      setStatus('authenticated')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await authStorage.deleteRefreshToken().catch(() => undefined)
        apiClient.clearAccessToken()
        setUser(null)
        setAuthReady(true)
        setStatus('unauthenticated')
        setErrorMessage('登录状态已失效，请重新登录')
        return
      }

      // A timeout, network failure, or 5xx does not prove that the refresh
      // session is invalid. Keep the rotated token and offer a retry.
      setErrorMessage(statusMessage(error))
      setAuthReady(true)
      setStatus('network-error')
    }
  }, [])

  useEffect(() => {
    void restore()
  }, [restore])

  const signIn = useCallback(async (input: LoginInput) => {
    setErrorMessage(null)
    try {
      const response = await login(input)
      await saveAuthResponse(response)
      apiClient.setAccessToken(response.accessToken)

      const me = await getCurrentUser()
      if (!me.user) throw unauthorizedError()
      setUser(me.user)
      setAuthReady(true)
      setStatus('authenticated')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await authStorage.deleteRefreshToken().catch(() => undefined)
        apiClient.clearAccessToken()
        setUser(null)
        setAuthReady(true)
        setStatus('unauthenticated')
      } else {
        setAuthReady(true)
        setStatus(isTransientAuthError(error) ? 'network-error' : 'unauthenticated')
      }
      setErrorMessage(statusMessage(error))
      throw error
    }
  }, [])

  const signOut = useCallback(async () => {
    let storedRefreshToken: string | null = null
    try {
      storedRefreshToken = await authStorage.getRefreshToken()
      if (storedRefreshToken || apiClient.getAccessToken()) {
        await logout(storedRefreshToken, apiClient.getAccessToken())
      }
    } catch {
      // Local logout is authoritative for the device even if the server is
      // unreachable. The next login creates a fresh mobile session.
    } finally {
      await authStorage.deleteRefreshToken().catch(() => undefined)
      apiClient.clearAccessToken()
      setUser(null)
      setErrorMessage(null)
      setAuthReady(true)
      setStatus('unauthenticated')
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    status,
    authReady,
    user,
    errorMessage,
    signIn,
    signOut,
    retryRestore: restore,
  }), [authReady, errorMessage, restore, signIn, signOut, status, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
