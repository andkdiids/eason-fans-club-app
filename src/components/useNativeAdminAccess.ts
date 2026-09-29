import { useEffect, useState } from 'react'
import { ecenterApi } from '@/src/api/ecenter'
import { useAuth } from '@/src/auth/AuthProvider'
import { hasNativeAdminAccess } from '@/src/lib/admin-access'

export type NativeAdminAccess = 'checking' | 'allowed' | 'denied' | 'unavailable'

export function useNativeAdminAccess(): NativeAdminAccess {
  const { status, authReady, user } = useAuth()
  const userId = user?.id || null
  const [checked, setChecked] = useState<{ userId: string; access: NativeAdminAccess } | null>(null)

  useEffect(() => {
    if (!authReady || status !== 'authenticated' || !userId) return
    let active = true
    void ecenterApi.list().then((features) => {
      if (active) setChecked({ userId, access: hasNativeAdminAccess(features) ? 'allowed' : 'denied' })
    }).catch(() => {
      if (active) setChecked({ userId, access: 'unavailable' })
    })
    return () => { active = false }
  }, [authReady, status, userId])

  if (!authReady) return 'checking'
  if (status !== 'authenticated') return 'denied'
  return userId && checked?.userId === userId ? checked.access : 'checking'
}
