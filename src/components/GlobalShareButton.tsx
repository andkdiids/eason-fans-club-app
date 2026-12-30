import { useState } from 'react'
import Svg, { Path } from 'react-native-svg'
import { ActivityIndicator, Alert, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import { shareGlobalTarget } from '@/src/lib/global-share-native'
import type { GlobalShareTarget } from '@/src/lib/global-share'
import { useAppTheme } from '@/src/theme'

export function GlobalShareButton({ target, accessibilityLabel = '分享', style, paperPlane = false }: Readonly<{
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
    {sharing ? <ActivityIndicator size="small" color={theme.colors.accent} /> : paperPlane ? <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M22 2 9 15M22 2l-8 20-5-7-7-5L22 2Z" stroke={theme.colors.accent} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg> : <SymbolView
      name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }}
      tintColor={theme.colors.accent}
      size={19}
    />}
  </Pressable>
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})
