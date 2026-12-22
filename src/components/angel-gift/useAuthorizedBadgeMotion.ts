import { useCallback, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { badgesApi } from '@/src/api/badges'
import { apiClient } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import type { AngelGiftVisibleBadge } from '@/src/types/angel-gift'

/** Network/lifecycle state only. Rendering and frame clocks own no React
 * state updates per frame, and a previous viewer/account cannot set this URL.
 */
export function useAuthorizedBadgeMotion(badge: AngelGiftVisibleBadge, detailsVisible: boolean) {
  const { sessionGeneration } = useAuth()
  const [motion, setMotion] = useState<{ key: string; uri: string } | null>(null)
  const motionKey = JSON.stringify([sessionGeneration, badge.id, badge.isOwned, badge.isHidden])
  useFocusEffect(useCallback(() => {
    if (!badge.isOwned || badge.isHidden || detailsVisible) return
    let active = true
    const generation = apiClient.getSessionGeneration()
    void badgesApi.detail(badge.id).then(({ badge: detail }) => {
      if (!active || generation !== apiClient.getSessionGeneration()) return null
      return badgesApi.motion(detail)
    }).then(uri => {
      if (active && uri && generation === apiClient.getSessionGeneration()) setMotion({ key: motionKey, uri })
    }).catch(() => undefined)
    return () => { active = false; setMotion(null) }
  }, [badge.id, badge.isHidden, badge.isOwned, detailsVisible, motionKey]))
  return motion?.key === motionKey && !detailsVisible ? motion.uri : null
}