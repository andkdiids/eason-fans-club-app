import { Screen } from '@/src/components/Screen'
import { Text } from 'react-native'
import { useAppTheme } from '@/src/theme'

/** The hidden legacy route remains a safe fallback; the main entry is the Home tab interaction. */
export default function CenterRouteFallback() {
  const theme = useAppTheme()
  return <Screen><Text style={{ color: theme.colors.text, padding: 24 }}>E院中心已移至首页入口。返回首页后，双击或上拉首页 Tab 即可打开。</Text></Screen>
}
