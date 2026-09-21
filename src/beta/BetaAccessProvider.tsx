import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import * as Crypto from 'expo-crypto'
import { ApiError, apiClient } from '@/src/api/client'
import { activateBeta, getMobileConfig, verifyBeta } from '@/src/api/beta'
import { BETA_CONFIG_CACHE_GRACE_MS, type BetaAccessStatus } from './constants'
import { withinGrace } from './grace'
import { betaStorage } from './storage'

type BetaAccessContextValue = {
  status: BetaAccessStatus
  errorMessage: string | null
  activate: (code: string) => Promise<boolean>
  retry: () => Promise<void>
}

const BetaAccessContext = createContext<BetaAccessContextValue | null>(null)

function isTransient(error: unknown) {
  return error instanceof ApiError && (error.status === 0 || error.status >= 500)
}

function userMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'BETA_INVALID') return '内测码无效，请检查后重试'
    if (error.code === 'BETA_USED') return '该内测码已被使用'
    if (error.code === 'BETA_EXPIRED') return '该内测码已过期'
    if (error.code === 'BETA_REVOKED' || error.code === 'BETA_CREDENTIAL_INVALID') return '你的内测资格已失效，请重新验证'
    if (error.code === 'RATE_LIMITED') return '尝试次数过多，请稍后再试'
    if (isTransient(error)) return '暂时无法连接服务器，请稍后重试'
  }
  return '暂时无法连接服务器，请稍后重试'
}

async function ensureInstallationId() {
  const existing = await betaStorage.getInstallationId()
  if (existing) return existing
  const generated = Crypto.randomUUID()
  await betaStorage.setInstallationId(generated)
  return generated
}

export function BetaAccessProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<BetaAccessStatus>('booting')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const installationRef = useRef<string | null>(null)
  const credentialRef = useRef<string | null>(null)

  const handleServerGate = useCallback((code: string) => {
    if (!['BETA_REQUIRED', 'BETA_REVOKED', 'BETA_EXPIRED', 'BETA_CREDENTIAL_INVALID'].includes(code)) return
    credentialRef.current = null
    void betaStorage.deleteCredential()
    void betaStorage.deleteVerifiedAt()
    setErrorMessage(code === 'BETA_REQUIRED' ? '请先完成内测验证' : '你的内测资格已失效，请重新验证')
    setStatus('needs-activation')
  }, [])

  useEffect(() => {
    apiClient.configureBetaAccess({
      getCredential: () => credentialRef.current,
      getInstallationId: () => installationRef.current,
      onBetaRequired: handleServerGate,
    })
  }, [handleServerGate])

  const bootstrap = useCallback(async () => {
    setStatus('booting')
    setErrorMessage(null)
    try {
      const installationId = await ensureInstallationId()
      installationRef.current = installationId
      const cache = await betaStorage.getConfigCache()
      let config: { betaAccessRequired: boolean }
      try {
        config = await getMobileConfig()
        await betaStorage.setConfigCache({ ...config, savedAt: Date.now() })
      } catch (error) {
        if (cache?.betaAccessRequired === false && Date.now() - cache.savedAt <= BETA_CONFIG_CACHE_GRACE_MS) {
          setStatus('bypassed')
          return
        }
        setErrorMessage(userMessage(error))
        setStatus('network-error')
        return
      }

      if (!config.betaAccessRequired) {
        // Gate OFF never deletes a credential; the server may require it again later.
        setStatus('bypassed')
        return
      }

      const credential = await betaStorage.getCredential()
      credentialRef.current = credential
      if (!credential) {
        setErrorMessage(null)
        setStatus('needs-activation')
        return
      }

      try {
        await verifyBeta(credential, installationId)
        await betaStorage.setVerifiedAt(Date.now())
        setStatus('valid')
      } catch (error) {
        if (error instanceof ApiError && (error.code === 'BETA_REVOKED' || error.code === 'BETA_EXPIRED' || error.code === 'BETA_CREDENTIAL_INVALID')) {
          credentialRef.current = null
          await betaStorage.deleteCredential().catch(() => undefined)
          await betaStorage.deleteVerifiedAt().catch(() => undefined)
          setErrorMessage(userMessage(error))
          setStatus('needs-activation')
          return
        }
        const verifiedAt = await betaStorage.getVerifiedAt()
        if (isTransient(error) && withinGrace(verifiedAt)) {
          setStatus('valid')
          return
        }
        setErrorMessage(userMessage(error))
        setStatus('network-error')
      }
    } catch (error) {
      setErrorMessage(userMessage(error))
      setStatus('network-error')
    }
  }, [])

  useEffect(() => { void bootstrap() }, [bootstrap])

  const activate = useCallback(async (code: string) => {
    const installationId = installationRef.current
    if (!installationId) {
      setErrorMessage('暂时无法连接服务器，请稍后重试')
      setStatus('network-error')
      return false
    }
    setErrorMessage(null)
    try {
      const response = await activateBeta(code, installationId)
      await betaStorage.setCredential(response.credential)
      await betaStorage.setVerifiedAt(Date.now())
      credentialRef.current = response.credential
      setStatus('valid')
      return true
    } catch (error) {
      setErrorMessage(userMessage(error))
      if (isTransient(error)) setStatus('network-error')
      else setStatus('needs-activation')
      return false
    }
  }, [])

  const value = useMemo<BetaAccessContextValue>(() => ({ status, errorMessage, activate, retry: bootstrap }), [activate, bootstrap, errorMessage, status])
  return <BetaAccessContext.Provider value={value}>{children}</BetaAccessContext.Provider>
}

export function useBetaAccess() {
  const context = useContext(BetaAccessContext)
  if (!context) throw new Error('useBetaAccess must be used within BetaAccessProvider')
  return context
}
