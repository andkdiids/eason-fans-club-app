import { useState } from 'react'
import { ActivityIndicator, Alert, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import { shareGlobalTarget } from '@/src/lib/global-share-native'
import type { GlobalShareTarget } from '@/src/lib/global-share'
import { useAppTheme } from '@/src/theme'

export function GlobalShareButton({ target, onShare, accessibilityLabel = '分享', style }: Readonly<{
  target?: GlobalShareTarget
  onShare?: () => Promise<void>
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
}>) {
  const theme = useAppTheme()
  const [sharing, setSharing] = useState(false)

  const share = async () => {
    if (sharing) return
    setSharing(true)
    try {
      if (onShare) await onShare()
      else if (target) await shareGlobalTarget(target)
      else throw new Error('分享内容暂不可用。')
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
    {sharing ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <SymbolView
      name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }}
      tintColor={theme.colors.accent}
      size={19}
    />}
  </Pressable>
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})
