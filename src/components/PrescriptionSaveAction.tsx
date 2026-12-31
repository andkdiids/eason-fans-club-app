import { useState } from 'react'
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, ToastAndroid, View } from 'react-native'
import { Asset, getPermissionsAsync, requestPermissionsAsync } from 'expo-media-library'
import { useAppTheme } from '@/src/theme'
import type { PrescriptionDraw } from '@/src/types/phase5'
import { exportPrescriptionPng } from '@/src/lib/prescription-export'
import { savePrescriptionImage } from '@/src/lib/prescription-save-flow'
import type { PrescriptionArtworkIdentity } from '@/src/lib/prescription-artwork-identity'

type SaveState = 'idle' | 'saving' | 'success' | 'permission' | 'error'

export function PrescriptionSaveAction({ draw, compact = false, menuItem = false, uid, nickname, avatarUrl }: Readonly<{ draw: PrescriptionDraw; compact?: boolean; menuItem?: boolean } & PrescriptionArtworkIdentity>) {
  const theme = useAppTheme()
  const [state, setState] = useState<SaveState>('idle')
  const [message, setMessage] = useState('')
  const [canAskAgain, setCanAskAgain] = useState(true)
  const [pending, setPending] = useState(false)

  const save = async () => {
    if (pending || !draw.lyric?.text || !draw.lyric.songTitle) return
    setPending(true)
    setState('saving')
    setMessage('正在准备处方图片…')
    try {
      let currentPermission: { status: string; canAskAgain: boolean } | null = null
      try {
        const current = await getPermissionsAsync(true, ['photo'])
        currentPermission = { status: current.status, canAskAgain: current.canAskAgain }
      } catch {
        setState('error')
        setMessage('无法确认照片写入权限，请稍后重试。')
        return
      }
      const result = await savePrescriptionImage({
        permission: currentPermission,
        requestPermission: async () => {
          const next = await requestPermissionsAsync(true, ['photo'])
          return { status: next.status, canAskAgain: next.canAskAgain }
        },
        capture: async () => (await exportPrescriptionPng(draw, undefined, { uid, nickname, avatarUrl })).uri,
        save: async (fileUri) => Asset.create(fileUri),
      })
      if (result.status === 'permission-required') {
        setCanAskAgain(result.canAskAgain)
        setState('permission')
        setMessage(result.canAskAgain
          ? '保存到相册需要照片写入权限；不会读取或上传你的相册。'
          : '照片写入权限已关闭，请在系统设置中允许后重试。')
      } else if (result.status === 'permission-error') {
        setState('error')
        setMessage('无法确认照片写入权限，请稍后重试。')
      } else if (result.status === 'capture-error') {
        setState('error')
        setMessage('处方卡片生成失败，请重试。')
      } else if (result.status === 'save-error') {
        setState('error')
        setMessage('卡片图片已生成，但未能保存到系统相册；请检查照片权限后重试。')
      } else {
        setState('success')
        setMessage('已保存到相册')
        if (Platform.OS === 'android') ToastAndroid.show('已保存到相册', ToastAndroid.SHORT)
      }
    } finally {
      setPending(false)
    }
  }

  const openSettings = async () => {
    try {
      await Linking.openSettings()
    } catch {
      setMessage('无法打开系统设置，请在应用权限中允许照片访问后重试。')
    }
  }

  return <View style={[styles.wrap, menuItem && styles.menuWrap]}>
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: pending }}
      disabled={pending}
      onPress={() => void save()}
      style={({ pressed }) => [styles.button, compact && styles.compact, { borderColor: theme.colors.border, backgroundColor: pressed ? theme.colors.accentSoft : theme.colors.surface, opacity: pending ? 0.65 : 1 }]}
    >
      {pending ? <ActivityIndicator size="small" color={theme.colors.accent} /> : null}
      <Text style={[styles.label, { color: theme.colors.text }]}>{pending ? '正在保存…' : state === 'success' ? '已保存到相册' : '保存处方'}</Text>
    </Pressable>
    {message && state !== 'success' ? <View style={styles.feedback}>
      <Text accessibilityRole={state === 'error' ? 'alert' : undefined} style={[styles.message, { color: state === 'error' ? theme.colors.danger : theme.colors.textMuted }]}>{message}</Text>
      {state === 'permission' && !canAskAgain ? <Pressable onPress={() => void openSettings()}><Text style={[styles.action, { color: theme.colors.accent }]}>打开设置</Text></Pressable> : null}
      {state === 'permission' || state === 'error' ? <Pressable onPress={() => void save()} disabled={pending}><Text style={[styles.action, { color: theme.colors.accent }]}>重试</Text></Pressable> : null}
    </View> : null}
  </View>
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', maxWidth: '100%' },
  menuWrap: { alignSelf: 'stretch' },
  button: { minHeight: 42, paddingHorizontal: 15, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  compact: { minHeight: 38, paddingHorizontal: 12 },
  label: { fontSize: 14, fontWeight: '700' },
  feedback: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 7 },
  message: { flexShrink: 1, fontSize: 12, lineHeight: 18 },
  action: { fontSize: 12, fontWeight: '700' },
})
