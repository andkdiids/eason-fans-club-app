import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import * as Crypto from 'expo-crypto'
import { ApiError, apiClient } from '@/src/api/client'
import { activateBeta, getMobileConfig, verifyBeta } from '@/src/api/beta'
import { APP_BETA_GATE_ENABLED, type BetaAccessStatus } from './constants'
import { betaAccessErrorMessage, isBetaAccessRetryableError } from './error-message'
import { withinGrace } from './grace'
import { isAppBetaGateRequired, mayUseCachedGateDisabledGrace } from './policy'
import { betaStorage } from './storage'

type BetaAccessContextValue = {
  status: BetaAccessStatus
  errorMessage: string | null
  activate: (code: string) => Promise<boolean>
  retry: () => Promise<void>
}

const BetaAccessContext = createContext<BetaAccessContextValue | null>(null)
const ACTIVATION_FEEDBACK_CODES = new Set([
  'BETA_INVALID',
  'BETA_USED',
  'BETA_EXPIRED',
  'BETA_REVOKED',
  'BETA_CREDENTIAL_INVALID',
  'BETA_REQUIRED',
  'BETA_NOT_ELIGIBLE',
  'NOT_ELIGIBLE',
  'RATE_LIMITED',
])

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
        if (mayUseCachedGateDisabledGrace(APP_BETA_GATE_ENABLED, cache?.betaAccessRequired === false, withinGrace(cache?.savedAt ?? null))) {
          setStatus('bypassed')
          return
        }
        setErrorMessage(betaAccessErrorMessage(error))
        setStatus('request-error')
        return
      }

      if (!isAppBetaGateRequired(APP_BETA_GATE_ENABLED, config.betaAccessRequired)) {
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
        if (error instanceof ApiError && (error.code === 'BETA_REQUIRED' || error.code === 'BETA_REVOKED' || error.code === 'BETA_EXPIRED' || error.code === 'BETA_CREDENTIAL_INVALID')) {
          credentialRef.current = null
          await betaStorage.deleteCredential().catch(() => undefined)
          await betaStorage.deleteVerifiedAt().catch(() => undefined)
          setErrorMessage(betaAccessErrorMessage(error))
          setStatus('needs-activation')
          return
        }
        const verifiedAt = await betaStorage.getVerifiedAt()
        if (isBetaAccessRetryableError(error) && withinGrace(verifiedAt)) {
          setStatus('valid')
          return
        }
        setErrorMessage(betaAccessErrorMessage(error))
        setStatus('request-error')
      }
    } catch (error) {
      setErrorMessage(betaAccessErrorMessage(error))
      setStatus('request-error')
    }
  }, [])

  useEffect(() => { void bootstrap() }, [bootstrap])

  const activate = useCallback(async (code: string) => {
    const installationId = installationRef.current
    if (!installationId) {
      setErrorMessage('内测验证暂时无法准备，请稍后重试')
      setStatus('request-error')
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
      setErrorMessage(betaAccessErrorMessage(error))
      if (error instanceof ApiError && ACTIVATION_FEEDBACK_CODES.has(error.code)) setStatus('needs-activation')
      else setStatus('request-error')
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
