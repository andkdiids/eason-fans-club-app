import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { DETAIL_ACTION_HEIGHT, DETAIL_ACTION_ICON_SLOT, DETAIL_ACTION_WIDTH, detailActionText } from '@/src/lib/detail-action-layout'
import { useAppTheme } from '@/src/theme'

type Props = {
  children?: ReactNode
  icon?: ReactNode
  label?: string
  count?: number | null
  disabled?: boolean
  onPress?: () => void
  accessibilityLabel?: string
  testID: string
}

export function DetailActionItem({
  children,
  icon,
  label = '',
  count,
  disabled = false,
  onPress,
  accessibilityLabel,
  testID,
}: Props) {
  const theme = useAppTheme()
  const content = children !== undefined
    ? <View style={styles.childContent}>{children}</View>
    : <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.control, { opacity: pressed && !disabled ? 0.7 : 1 }]}
        testID={`${testID}-control`}
      >
        <View style={styles.row}>
          <View style={styles.iconSlot}>{icon}</View>
          <Text numberOfLines={1} style={[styles.label, { color: theme.colors.textMuted }]}>{detailActionText(count, label)}</Text>
        </View>
      </Pressable>

  return <View style={styles.slot} testID={testID}>{content}</View>
}

const styles = StyleSheet.create({
  slot: { width: DETAIL_ACTION_WIDTH, height: DETAIL_ACTION_HEIGHT, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  childContent: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  control: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  row: { height: DETAIL_ACTION_ICON_SLOT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  iconSlot: { width: DETAIL_ACTION_ICON_SLOT, height: DETAIL_ACTION_ICON_SLOT, alignItems: 'center', justifyContent: 'center' },
  label: { flexShrink: 0, fontSize: 15, includeFontPadding: false, lineHeight: 20, textAlignVertical: 'center', fontVariant: ['tabular-nums'] },
})
