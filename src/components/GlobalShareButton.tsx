import { useState } from 'react'
import { SharePlaneIcon } from '@/src/components/SharePlaneIcon'
import { ActivityIndicator, Alert, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { shareGlobalTarget } from '@/src/lib/global-share-native'
import type { GlobalShareTarget } from '@/src/lib/global-share'
import { useAppTheme } from '@/src/theme'

export function GlobalShareButton({ target, accessibilityLabel = '分享', style }: Readonly<{
  target: GlobalShareTarget
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  paperPlane?: boolean
}>) {
  const theme = useAppTheme()
  const [sharing, setSharing] = useState(false)

  const share = async () => {
    if (sharing) return
    setSharing(true)
    try {
      await shareGlobalTarget(target)
    } catch {
      Alert.alert('暂时无法分享', '请稍后重试。')
    } finally {
      setSharing(false)
    }
  }

  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ disabled: sharing }}
    disabled={sharing}
    onPress={() => void share()}
    style={({ pressed }) => [styles.button, { opacity: sharing ? 0.65 : pressed ? 0.55 : 1 }, style]}
  >
    {sharing ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <SharePlaneIcon color={theme.colors.accent}/>}
  </Pressable>
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})
