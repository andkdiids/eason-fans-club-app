import { useState } from 'react'
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { SharePlaneIcon } from '@/src/components/SharePlaneIcon'
import * as Sharing from 'expo-sharing'
import type { PrescriptionDraw } from '@/src/types/phase5'
import { exportPrescriptionPng } from '@/src/lib/prescription-export'
import type { PrescriptionArtworkIdentity } from '@/src/lib/prescription-artwork-identity'
import { useAppTheme } from '@/src/theme'

export function PrescriptionShareAction({ draw, uid, nickname, avatarUrl, compact = false, menuItem = false }: Readonly<{
  draw: PrescriptionDraw
  compact?: boolean
  menuItem?: boolean
} & PrescriptionArtworkIdentity>) {
  const theme = useAppTheme()
  const [pending, setPending] = useState(false)

  const share = async () => {
    if (pending || !draw.lyric?.text || !draw.lyric.songTitle) return
    setPending(true)
    try {
      const image = await exportPrescriptionPng(draw, undefined, { uid, nickname, avatarUrl })
      const available = await Sharing.isAvailableAsync()
      if (!available) {
        Alert.alert('暂时无法分享', '当前设备暂不支持分享图片，请稍后重试。')
        return
      }
      await Sharing.shareAsync(image.uri, { mimeType: 'image/png', dialogTitle: '分享每日处方', UTI: 'public.png' })
    } catch {
      Alert.alert('暂时无法分享', '请稍后重试。')
    } finally {
      setPending(false)
    }
  }

  const control = <Pressable accessibilityRole="button" accessibilityLabel="分享处方图片" accessibilityState={{ disabled: pending }} disabled={pending} onPress={() => void share()} style={({ pressed }) => [compact ? styles.iconButton : styles.button, !compact && { backgroundColor: menuItem ? theme.colors.surface : theme.colors.accent }, menuItem && { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border }, { opacity: pending ? 0.65 : pressed ? 0.55 : 1 }]}>
    {pending ? <ActivityIndicator size="small" color={theme.colors.accent} /> : compact ? <SharePlaneIcon color={theme.colors.accent} size={19}/> : null}
    {!compact ? <Text style={[styles.label, { color: menuItem ? theme.colors.text : theme.colors.surface }]}>{pending ? '正在准备…' : '分享处方'}</Text> : null}
  </Pressable>
  return compact ? control : <View style={[styles.wrap,menuItem&&styles.menuWrap]}>{control}</View>
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', marginTop: 10 },
  menuWrap: { alignSelf: 'stretch', marginTop: 0 },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '700' },
})
