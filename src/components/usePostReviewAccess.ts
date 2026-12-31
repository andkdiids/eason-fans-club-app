import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { adminCenterApi } from '@/src/api/admin-center'
import { ecenterApi } from '@/src/api/ecenter'
import { useAuth } from '@/src/auth/AuthProvider'
import { hasNativeAdminAccess } from '@/src/lib/admin-access'

type LayoutHint = { identity: string; allowed: boolean; checkedAt: number }
let hint: LayoutHint | null = null
let pending: { identity: string; promise: Promise<boolean> } | null = null
let decisionVersion = 0

function readAccess(identity: string) {
  if (pending?.identity === identity) return pending.promise
  const promise = (async () => {
    const features = await ecenterApi.list()
    if (!hasNativeAdminAccess(features)) return false
    const modules = await adminCenterApi.capabilities()
    return modules.some(module => module.id === 'posts' && module.available && module.scopes.includes('post_manage'))
  })().finally(() => { if (pending?.promise === promise) pending = null })
  pending = { identity, promise }
  return promise
}

function rememberLayout(identity: string, allowed: boolean) {
  hint = { identity, allowed, checkedAt: Date.now() }
  return hint
}
function recentLayout(identity: string | null) {
  return identity && hint?.identity === identity && Date.now() - hint.checkedAt < 60_000 ? hint : null
}
function useReviewIdentity(enabled: boolean) {
  const { user, status, authReady, sessionGeneration } = useAuth()
  return enabled && authReady && status === 'authenticated' && user?.id ? `${user.id}:${sessionGeneration}` : null
}

/** Warm only navigation shape while the base shell is available. It grants
 * no access to review records, which must be checked again on focus. */
export function usePostReviewLayoutPreload() {
  const identity = useReviewIdentity(true)
  useEffect(() => {
    if (!identity || recentLayout(identity)) return
    let active = true
    const version = decisionVersion
    void readAccess(identity).then(allowed => {
      if (active && version === decisionVersion) rememberLayout(identity, allowed)
    }).catch(() => { /* focused access still checks independently */ })
    return () => { active = false }
  }, [identity])
}

export function usePostReviewAccess(enabled = true) {
  const identity = useReviewIdentity(enabled)
  const [grant, setGrant] = useState<string | null>(null)
  const [layout, setLayout] = useState<LayoutHint | null>(() => recentLayout(identity))

  const revoke = useCallback(() => {
    decisionVersion++
    if (identity) setLayout(rememberLayout(identity, false))
    setGrant(null)
  }, [identity])

  useFocusEffect(useCallback(() => {
    if (!identity) return
    let active = true
    let generation = 0
    const refresh = async () => {
      const request = ++generation
      const version = decisionVersion
      try {
        const allowed = await readAccess(identity)
        if (!active || request !== generation || version !== decisionVersion) return
        setLayout(rememberLayout(identity, allowed))
        setGrant(allowed ? identity : null)
      } catch {
        if (active && request === generation && version === decisionVersion) {
          setLayout(rememberLayout(identity, false))
          setGrant(null)
        }
      }
    }
    void refresh()
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void refresh() })
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh() }, 30_000)
    // Keep only navigation shape on blur; revoke real content access.
    return () => { active = false; listener.remove(); clearInterval(timer); setGrant(null) }
  }, [identity]))

  const currentLayout = layout?.identity === identity ? layout : recentLayout(identity)
  return {
    scope: identity && grant === identity ? identity : null,
    layoutReady: !identity || Boolean(currentLayout),
    layoutHasReviews: Boolean(identity && currentLayout?.allowed),
    revoke,
  }
}
