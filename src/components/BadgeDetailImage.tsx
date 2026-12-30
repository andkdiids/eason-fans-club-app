import { useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { useIsFocused } from 'expo-router'
import { BadgeImage } from './BadgeImage'
import { usePublicBadgeMotion } from './angel-gift/usePublicBadgeMotion'
import { isBadgeMotionPoster, publicDirectBadgeGif } from '@/src/lib/badge-motion-poster'
import type { Badge } from '@/src/types/badges'

type StillBadge = Pick<Badge, 'imageUrl' | 'name'>

/** The layer is keyed by the authorized URL and unmounted when the route loses
 * focus. The approved static poster stays visible until native decode succeeds.
 */
function MotionBadgeDisplay({ uri, badge, size }: { uri: string; badge: StillBadge; size: number }) {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  return <View style={{ width: size, height: size }}>
    {!ready || failed ? <BadgeImage badge={badge} size={size} /> : null}
    {!failed ? <Image source={{ uri }} accessibilityLabel={badge.name} resizeMode="contain" fadeDuration={0} style={[StyleSheet.absoluteFill, { opacity: ready ? 1 : 0 }]} onLoad={() => setReady(true)} onError={() => setFailed(true)} /> : null}
  </View>
}

/** Opened detail only: preserve the original animation and do not guess paths. */
export function BadgeDetailImage({ badge, size = 112 }: { badge: Badge; size?: number }) {
  const focused = useIsFocused()
  const canAnimate = focused && badge.visibility === 'PUBLIC' && badge.status === 'OBTAINED' && badge.isEnabled && !badge.isGrayed
  const direct = canAnimate ? publicDirectBadgeGif(badge.imageUrl) : undefined
  const enabled = canAnimate && !direct && isBadgeMotionPoster(badge.imageUrl)
  const uri = usePublicBadgeMotion(badge.id, enabled) ?? direct
  const concealed = badge.status === 'HIDDEN' || (badge.visibility !== 'PUBLIC' && badge.status !== 'OBTAINED')
  const still = concealed ? { name: '未揭晓收藏款', imageUrl: null } : badge
  return uri ? <MotionBadgeDisplay key={uri} uri={uri} badge={still} size={size} /> : <BadgeImage badge={still} size={size} />
}
