import { useCallback, useState } from 'react'
import { Image, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { apiClient } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { equippedFrameGeometry, readEquippedFrame, type EquippedAvatarFrame } from '@/src/lib/equipped-avatar-frame'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { Avatar } from './Avatar'

export function FramedAvatar({ uid, uri, label, size }: { uid: number; uri?: string | null; label?: string | null; size: number }) {
  const { sessionGeneration } = useAuth()
  const key = JSON.stringify([sessionGeneration, uid])
  const [record, setRecord] = useState<{ key: string; frame: EquippedAvatarFrame | null } | null>(null)
  useFocusEffect(useCallback(() => {
    let active = true
    const generation = apiClient.getSessionGeneration()
    if (!Number.isSafeInteger(uid) || uid <= 0) return
    void apiClient.get<unknown>(`/api/avatar-frames/equipped?uids=${uid}`).then(response => {
      if (active && generation === apiClient.getSessionGeneration()) setRecord({ key, frame: readEquippedFrame(response, uid) })
    }).catch(() => {
      if (active) setRecord({ key, frame: null })
    })
    return () => { active = false; setRecord(null) }
  }, [key, uid]))
  const frame = record?.key === key ? record.frame : null
  const frameUri = resolveMediaUrl(frame?.imageUrl)
  const geometry = frame ? equippedFrameGeometry(size, frame) : null
  return <View style={{ width: size, height: size, overflow: 'visible' }}>
    <Avatar key={key} uri={uri} label={label} size={size} />
    {frameUri && geometry ? <View pointerEvents="none" style={{ position: 'absolute', left: geometry.left, top: geometry.top, width: geometry.size, height: geometry.size }}>
      <Image accessible={false} source={{ uri: frameUri }} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
    </View> : null}
  </View>
}