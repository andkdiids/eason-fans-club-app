import { useState } from 'react'
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import type { PrescriptionDraw } from '@/src/types/phase5'
import { exportPrescriptionPng } from '@/src/lib/prescription-export'
import { shareGlobalTarget } from '@/src/lib/global-share-native'
import type { PrescriptionArtworkIdentity } from '@/src/lib/prescription-artwork-identity'
import { useAppTheme } from '@/src/theme'

export function PrescriptionShareAction({ draw, uid, nickname, avatarUrl }: Readonly<{
  draw: PrescriptionDraw
} & PrescriptionArtworkIdentity>) {
  const theme = useAppTheme()
  const [pending, setPending] = useState(false)

  const share = async () => {
    if (pending || !draw.lyric?.text || !draw.lyric.songTitle) return
    setPending(true)
    try {
      const artwork = await exportPrescriptionPng(draw, undefined, { uid, nickname, avatarUrl })
      await shareGlobalTarget({ kind: 'prescription', dateKey: draw.dateKey, songTitle: draw.lyric.songTitle }, artwork.uri)
    } catch {
      Alert.alert('暂时无法分享', '请稍后重试。')
    } finally {
      setPending(false)
    }
  }

  return <View style={styles.wrap}>
    <Pressable accessibilityRole="button" accessibilityLabel="分享处方图片" accessibilityState={{ disabled: pending }} disabled={pending} onPress={() => void share()} style={[styles.button, { backgroundColor: theme.colors.accent, opacity: pending ? 0.65 : 1 }]}>
      {pending ? <ActivityIndicator size="small" color={theme.colors.surface} /> : null}
      <Text style={[styles.label, { color: theme.colors.surface }]}>{pending ? '正在准备…' : '分享处方'}</Text>
    </Pressable>
  </View>
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', marginTop: 10 },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  label: { fontSize: 14, fontWeight: '700' },
})
