import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { apiClient } from '@/src/api/client'
import { motionAsset } from '@/src/lib/angel-cd'
import { useAuth } from '@/src/auth/AuthProvider'

/** Request only the verified public display asset for an explicitly opened badge.
 * Static poster remains visible while the unchanged original animation loads.
 */
export function usePublicBadgeMotion(id: string | undefined, enabled: boolean): string | undefined {
  const { status, user } = useAuth()
  const owner = user?.id
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  const [motion, setMotion] = useState<{ id: string; owner: string; uri: string }>()
  useEffect(() => {
    if (!enabled) return
    setForeground(AppState.currentState === 'active')
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'))
    return () => subscription.remove()
  }, [enabled])
  useEffect(() => {
    setMotion(undefined)
    if (!enabled || !foreground || AppState.currentState !== 'active' || status !== 'authenticated' || !owner || !id || !/^[a-zA-Z0-9_-]{1,191}$/.test(id)) return
    let live = true
    void apiClient.get<unknown>('/api/badges/' + id + '/motion', { authenticated: true, timeoutMs: 12000 })
      .then(result => {
        const uri = motionAsset(result)
        if (live && uri) setMotion({ id, owner, uri })
      })
      .catch(() => { if (live) setMotion(undefined) })
    return () => { live = false }
  }, [id, enabled, foreground, status, owner])
  return enabled && foreground && AppState.currentState === 'active' && status === 'authenticated' && motion?.owner === owner && motion?.id === id
    ? motion?.uri : undefined
}
