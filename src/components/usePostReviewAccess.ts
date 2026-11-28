import { useCallback, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { adminCenterApi } from '@/src/api/admin-center'
import { ecenterApi } from '@/src/api/ecenter'
import { useAuth } from '@/src/auth/AuthProvider'
import { hasNativeAdminAccess } from '@/src/lib/admin-access'

export function usePostReviewAccess(enabled = true) {
  const { user, status, authReady, sessionGeneration } = useAuth()
  const identity = enabled && authReady && status === 'authenticated' && user?.id ? `${user.id}:${sessionGeneration}` : null
  const [grant, setGrant] = useState<string | null>(null)

  const revoke = useCallback(() => {
    setGrant(null)
  }, [])

  useFocusEffect(useCallback(() => {
    if (!identity) return
    let active = true
    let generation = 0
    const refresh = async () => {
      const request = ++generation
      try {
        const features = await ecenterApi.list()
        if (!active || request !== generation) return
        if (!hasNativeAdminAccess(features)) { setGrant(null); return }
        const modules = await adminCenterApi.capabilities()
        if (active && request === generation) setGrant(modules.some(module => module.id === 'posts' && module.available && module.scopes.includes('post_manage')) ? identity : null)
      } catch {
        if (active && request === generation) setGrant(null)
      }
    }
    void refresh()
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void refresh() })
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh() }, 30_000)
    return () => { active = false; listener.remove(); clearInterval(timer); setGrant(null) }
  }, [identity]))

  return { scope: identity && grant === identity ? identity : null, revoke }
}
