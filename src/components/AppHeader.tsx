import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'

type AppHeaderProps = {
  title: string
  subtitle?: string
  actions?: ReactNode
  leading?: ReactNode
  compact?: boolean
  horizontalPadding?: number
  onTitlePress?: () => void
  testID?: string
}

export function AppHeader({ title, subtitle, actions, leading, compact = false, horizontalPadding, onTitlePress, testID }: AppHeaderProps) {
  const theme = useAppTheme()
  return (
    <View
      accessibilityRole="header"
      testID={testID}
      style={[styles.header, { minHeight: compact ? theme.spacing.headerHeight : undefined, paddingHorizontal: horizontalPadding ?? theme.spacing.pageHorizontal }]}
    >
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      {onTitlePress ? <Pressable accessibilityRole="button" accessibilityLabel={`${title}，返回顶部`} onPress={onTitlePress} style={styles.copy}>
        <Text numberOfLines={1} style={[styles.title, { color: theme.colors.text, fontSize: compact ? 22 : theme.typography.pageTitle }]}>{title}</Text>
        {subtitle ? <Text numberOfLines={1} style={[styles.subtitle, { color: theme.colors.textMuted }]}>{subtitle}</Text> : null}
      </Pressable> : <View style={styles.copy}>
        <Text numberOfLines={1} style={[styles.title, { color: theme.colors.text, fontSize: compact ? 22 : theme.typography.pageTitle }]}>{title}</Text>
        {subtitle ? <Text numberOfLines={1} style={[styles.subtitle, { color: theme.colors.textMuted }]}>{subtitle}</Text> : null}
      </View>}
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  header: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  leading: { alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, justifyContent: 'center' },
  title: { fontWeight: '700', letterSpacing: -0.35 },
  subtitle: { marginTop: 2, fontSize: 11, lineHeight: 15 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
})
