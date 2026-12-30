import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { ApiError, apiClient } from '@/src/api/client'
import { getCurrentUser, login, logout, refresh, type AuthResponse } from '@/src/api/auth'
import { resolveRefreshedUser } from '@/src/auth/refresh-identity'
import { authStorage } from '@/src/auth/storage'
import { SavedAccountLimitError, type SavedAccount } from '@/src/auth/account-storage'
import type { AuthContextValue, AuthStatus, LoginInput } from '@/src/auth/types'
import type { UserSummary } from '@/src/types/user'

const AuthContext = createContext<AuthContextValue | null>(null)

function statusMessage(error: unknown) {
  if (error instanceof SavedAccountLimitError) return error.message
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

function authUser(user: UserSummary | null | undefined, expectedId?: string) {
  if (!user || typeof user.id !== 'string' || !user.id || (expectedId && user.id !== expectedId)) throw unauthorizedError()
  return user
}

async function verifyRefreshSession(refreshToken: string, expectedId?: string) {
  const response = await refresh(refreshToken)
  const user = await resolveRefreshedUser(response.user, expectedId, async () => (await getCurrentUser(response.accessToken)).user)
  return { response, user }
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>('booting')
  const [authReady, setAuthReady] = useState(false)
  const [user, setUser] = useState<UserSummary | null>(null)
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>([])
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null)
  const [isAddingAccount, setIsAddingAccount] = useState(false)
  const [reloginAccountId, setReloginAccountId] = useState<string | null>(null)
  const [sessionGeneration, setSessionGeneration] = useState(0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const accountSwitchEpoch = useRef(0)

  const syncSavedAccounts = useCallback(async () => {
    const [accounts, activeId] = await Promise.all([authStorage.getAccounts(), authStorage.getActiveAccountId()])
    setSavedAccounts(accounts)
    setActiveAccountId(activeId)
    return { accounts, activeId }
  }, [])

  const commitAuthenticatedUser = useCallback(async (authUserSummary: UserSummary, refreshToken: string, accessToken: string) => {
    accountSwitchEpoch.current += 1
    await authStorage.saveAndActivate(authUserSummary, refreshToken)
    apiClient.setAccessToken(accessToken)
    setSessionGeneration((value) => value + 1)
    setUser(authUserSummary)
    setSavedAccounts(await authStorage.getAccounts())
    setActiveAccountId(authUserSummary.id)
    setAuthReady(true)
    setErrorMessage(null)
    setStatus('authenticated')
  }, [])

  const activateMostRecentSavedAccount = useCallback(async (excludedId?: string) => {
    const accounts = (await authStorage.getAccounts()).filter((account) => account.id !== excludedId)
      .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    for (const account of accounts) {
      const token = await authStorage.getAccountRefreshToken(account.id)
      if (!token) {
        await authStorage.markNeedsRelogin(account.id)
        continue
      }
      try {
        const { response, user: nextUser } = await verifyRefreshSession(token, account.id)
        await authStorage.activateAccount(nextUser, response.refreshToken)
        apiClient.setAccessToken(response.accessToken)
        setSessionGeneration((value) => value + 1)
        setUser(nextUser)
        await syncSavedAccounts()
        setAuthReady(true)
        setErrorMessage(null)
        setStatus('authenticated')
        return true
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          await authStorage.markNeedsRelogin(account.id)
          continue
        }
        throw error
      }
    }
    return false
  }, [syncSavedAccounts])

  const handleSessionExpired = useCallback(async () => {
    accountSwitchEpoch.current += 1
    await authStorage.deleteRefreshToken().catch(() => undefined)
    apiClient.clearAccessToken()
    setSessionGeneration((value) => value + 1)
    setUser(null)
    setActiveAccountId(null)
    try {
      if (await activateMostRecentSavedAccount()) return
    } catch (error) {
      setErrorMessage(statusMessage(error))
      setAuthReady(true)
      setStatus('network-error')
      return
    }
    await syncSavedAccounts().catch(() => undefined)
    setErrorMessage('登录状态已失效，请重新登录')
    setAuthReady(true)
    setStatus('unauthenticated')
  }, [activateMostRecentSavedAccount, syncSavedAccounts])

  useEffect(() => {
    apiClient.configureAuthSession({
      getSessionId: authStorage.getActiveAccountId,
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
    let initialAccounts: SavedAccount[] = []
    let initialActiveId: string | null = null
    try {
      storedRefreshToken = await authStorage.getRefreshToken()
      const saved = await syncSavedAccounts()
      initialAccounts = saved.accounts
      initialActiveId = saved.activeId
    } catch (error) {
      setErrorMessage(statusMessage(error))
      setAuthReady(true)
      setStatus('network-error')
      return
    }

    if (!storedRefreshToken && initialAccounts.length === 0) {
      apiClient.clearAccessToken()
      setUser(null)
      setAuthReady(true)
      setStatus('unauthenticated')
      return
    }

    const orderedAccounts = [...initialAccounts].sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    const candidates: { id?: string; token: string }[] = []
    if (initialActiveId && storedRefreshToken) candidates.push({ id: initialActiveId, token: storedRefreshToken })
    for (const account of orderedAccounts) {
      if (account.id === initialActiveId) continue
      const token = await authStorage.getAccountRefreshToken(account.id).catch(() => null)
      if (token) candidates.push({ id: account.id, token })
    }
    // Migrate a pre-multi-account installation whose active token has no index entry.
    if (!initialActiveId && storedRefreshToken) candidates.push({ token: storedRefreshToken })

    for (const candidate of candidates) {
      try {
        const { response, user: restoredUser } = await verifyRefreshSession(candidate.token, candidate.id)
        await commitAuthenticatedUser(restoredUser, response.refreshToken, response.accessToken)
        return
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          if (candidate.id) await authStorage.markNeedsRelogin(candidate.id).catch(() => undefined)
          else await authStorage.deleteRefreshToken().catch(() => undefined)
          continue
        }
        // Network/server failures do not prove that the credential expired.
        setErrorMessage(statusMessage(error))
        setAuthReady(true)
        setStatus('network-error')
        return
      }
    }

    apiClient.clearAccessToken()
    setUser(null)
    setActiveAccountId(null)
    await syncSavedAccounts().catch(() => undefined)
    setAuthReady(true)
    setStatus('unauthenticated')
    setErrorMessage(initialAccounts.length ? '已保存的账号需要重新登录' : null)
  }, [commitAuthenticatedUser, syncSavedAccounts])

  useEffect(() => { void restore() }, [restore])

  const signIn = useCallback(async (input: LoginInput) => {
    setErrorMessage(null)
    try {
      const response = await login(input)
      const me = await getCurrentUser(response.accessToken)
      await commitAuthenticatedUser(authUser(me.user || response.user), response.refreshToken, response.accessToken)
      setIsAddingAccount(false)
      setReloginAccountId(null)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        // A failed login attempt must never clear a previously active account.
      } else {
        if (!user) {
          setAuthReady(true)
          setStatus(isTransientAuthError(error) ? 'network-error' : 'unauthenticated')
        }
      }
      setErrorMessage(statusMessage(error))
      throw error
    }
  }, [commitAuthenticatedUser, user])

  const beginAddAccount = useCallback(() => { setErrorMessage(null); setIsAddingAccount(true) }, [])
  const beginReloginAccount = useCallback((userId: string) => { setErrorMessage(null); setReloginAccountId(userId); setIsAddingAccount(true) }, [])
  const cancelAddAccount = useCallback(() => { setIsAddingAccount(false); setReloginAccountId(null); setErrorMessage(null) }, [])

  const addAccount = useCallback(async (input: LoginInput) => {
    setErrorMessage(null)
    let response: AuthResponse | null = null
    try {
      // Login and profile verification use the candidate token explicitly. The
      // active account is not changed until SecureStore has committed the new
      // account and its refresh token.
      response = await login(input)
      const me = await getCurrentUser(response.accessToken)
      const candidate = authUser(me.user || response.user)
      if (reloginAccountId && candidate.id !== reloginAccountId) {
        throw new ApiError(400, 'ACCOUNT_ID_MISMATCH', '请使用该账号重新登录')
      }
      await commitAuthenticatedUser(candidate, response.refreshToken, response.accessToken)
      setIsAddingAccount(false)
      setReloginAccountId(null)
    } catch (error) {
      if (response) await logout(response.refreshToken, response.accessToken).catch(() => undefined)
      setErrorMessage(statusMessage(error))
      throw error
    }
  }, [commitAuthenticatedUser, reloginAccountId])

  const switchAccount = useCallback(async (userId: string) => {
    if (userId === user?.id) return
    const switchEpoch = ++accountSwitchEpoch.current
    const refreshToken = await authStorage.getAccountRefreshToken(userId)
    if (!refreshToken) throw new ApiError(401, 'ACCOUNT_RELOGIN_REQUIRED', '该账号需要重新登录')
    try {
      const { response, user: nextUser } = await verifyRefreshSession(refreshToken, userId)
      if (accountSwitchEpoch.current !== switchEpoch) throw new ApiError(409, 'STALE_ACCOUNT_SWITCH', '账号切换已取消，请重试')
      const accounts = await authStorage.activateAccount(nextUser, response.refreshToken)
      if (accountSwitchEpoch.current !== switchEpoch) throw new ApiError(409, 'STALE_ACCOUNT_SWITCH', '账号切换已取消，请重试')
      apiClient.setAccessToken(response.accessToken)
      setSessionGeneration((value) => value + 1)
      setUser(nextUser)
      setSavedAccounts(accounts)
      setActiveAccountId(nextUser.id)
      setStatus('authenticated')
      setAuthReady(true)
      setErrorMessage(null)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSavedAccounts(await authStorage.markNeedsRelogin(userId))
      }
      throw error
    }
  }, [user?.id])

  const signOut = useCallback(async () => {
    accountSwitchEpoch.current += 1
    const currentUserId = user?.id || await authStorage.getActiveAccountId()
    const currentRefreshToken = await authStorage.getRefreshToken().catch(() => null)
    const currentAccessToken = apiClient.getAccessToken()
    try {
      if (currentRefreshToken || currentAccessToken) await logout(currentRefreshToken, currentAccessToken)
    } catch {
      // Local logout is authoritative even if the network is unavailable.
    }

    if (currentUserId) await authStorage.removeAccount(currentUserId).catch(() => undefined)
    await authStorage.deleteRefreshToken().catch(() => undefined)
    apiClient.clearAccessToken()
    setSessionGeneration((value) => value + 1)
    setUser(null)
    setActiveAccountId(null)
    setAuthReady(false)
    setStatus('restoring')

    try {
      if (await activateMostRecentSavedAccount(currentUserId || undefined)) return 'authenticated' as const
    } catch (error) {
      setErrorMessage(statusMessage(error))
      setAuthReady(true)
      setStatus('network-error')
      await syncSavedAccounts().catch(() => undefined)
      return 'network-error' as const
    }

    await syncSavedAccounts().catch(() => undefined)
    setAuthReady(true)
    setStatus('unauthenticated')
    setErrorMessage(null)
    return 'unauthenticated' as const
  }, [activateMostRecentSavedAccount, syncSavedAccounts, user?.id])

  const removeAccount = useCallback(async (userId: string) => {
    if (userId === user?.id) {
      await signOut()
      return
    }
    setSavedAccounts(await authStorage.removeAccount(userId))
  }, [signOut, user?.id])

  const value = useMemo<AuthContextValue>(() => ({
    status,
    authReady,
    user,
    savedAccounts,
    activeAccountId,
    isAddingAccount,
    reloginAccountId,
    sessionGeneration,
    errorMessage,
    signIn,
    addAccount,
    beginAddAccount,
    beginReloginAccount,
    cancelAddAccount,
    switchAccount,
    removeAccount,
    signOut,
    retryRestore: restore,
  }), [activeAccountId, addAccount, authReady, beginAddAccount, beginReloginAccount, cancelAddAccount, errorMessage, isAddingAccount, reloginAccountId, removeAccount, restore, savedAccounts, sessionGeneration, signIn, signOut, status, switchAccount, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
