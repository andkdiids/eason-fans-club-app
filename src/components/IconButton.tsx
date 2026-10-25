import { Pressable, StyleSheet, View } from 'react-native'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import { useAppTheme } from '@/src/theme'

type IconButtonProps = {
  accessibilityLabel: string
  ios: string
  android: string
  onPress: () => void
  testID?: string
  size?: number
}

export function IconButton({ accessibilityLabel, ios, android, onPress, testID, size = 20 }: IconButtonProps) {
  const theme = useAppTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.58 : 1 }]}
    >
      <SymbolView
        name={{ ios: ios as SFSymbol, android: android as AndroidSymbol, web: android as AndroidSymbol }}
        tintColor={theme.colors.textMuted}
        size={size}
        fallback={<View style={[styles.fallback, { borderColor: theme.colors.textMuted }]} />}
      />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  fallback: { width: 14, height: 14, borderWidth: 1.5, borderRadius: 3 },
})
