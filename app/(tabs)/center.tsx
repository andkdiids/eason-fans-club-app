import { Screen } from '@/src/components/Screen'
import { Text } from 'react-native'
import { useAppTheme } from '@/src/theme'

/** The center is a sheet action, not a standalone tab destination. */
export default function CenterRouteFallback() {
  const theme = useAppTheme()
  return <Screen><Text style={{ color: theme.colors.text, padding: 24 }}>请从底部导航打开 E院中心。</Text></Screen>
}
