import { StatusBar } from 'expo-status-bar'
import { type StyleProp, type ViewStyle } from 'react-native'
import { SafeAreaView, type Edge } from 'react-native-safe-area-context'
import { useAppTheme } from '@/src/theme'

type ScreenProps = {
  children: React.ReactNode
  edges?: Edge[]
  style?: StyleProp<ViewStyle>
}

export function Screen({ children, edges = ['top', 'bottom'], style }: ScreenProps) {
  const theme = useAppTheme()
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: theme.colors.background }, style]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      {children}
    </SafeAreaView>
  )
}
