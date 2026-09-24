import { StyleSheet, View, type ViewStyle } from 'react-native'
import { useAppTheme } from '@/src/theme'

export function Divider({ style }: { style?: ViewStyle }) {
  const theme = useAppTheme()
  return <View style={[styles.divider, { backgroundColor: theme.colors.border }, style]} />
}

const styles = StyleSheet.create({ divider: { height: StyleSheet.hairlineWidth, width: '100%' } })
