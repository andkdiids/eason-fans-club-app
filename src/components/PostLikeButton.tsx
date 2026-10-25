import { Pressable, StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useAppTheme } from '@/src/theme'
import { formatPostLikeCount } from '@/src/lib/post-like-format'

const HEART_PATH = 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z'

export function PostLikeButton({ liked, count, pending = false, disabled = false, size = 15, iconSlotSize, countFontSize, countLineHeight, emptyLabel, onPress, accessibilityLabel }: {
  liked: boolean
  count: number
  pending?: boolean
  disabled?: boolean
  size?: number
  iconSlotSize?: number
  countFontSize?: number
  countLineHeight?: number
  emptyLabel?: string
  onPress: () => void
  accessibilityLabel?: string
}) {
  const theme = useAppTheme()
  const iconColor = liked ? theme.colors.accent : theme.colors.textMuted
  const defaultLineHeight = size + 2
  const lineHeight = countLineHeight ?? defaultLineHeight
  const resolvedIconSlotSize = iconSlotSize ?? defaultLineHeight
  const contentHeight = Math.max(lineHeight, resolvedIconSlotSize)
  const countText = count > 0 ? formatPostLikeCount(count) : emptyLabel ?? formatPostLikeCount(count)

  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel || (liked ? `取消点赞，${count} 个赞` : `点赞，${count} 个赞`)}
    accessibilityState={{ selected: liked, disabled: disabled || pending }}
    disabled={disabled || pending}
    hitSlop={6}
    onPress={(event) => {
      event.stopPropagation()
      onPress()
    }}
    style={({ pressed }) => [styles.touchTarget, { opacity: pressed ? 0.68 : 1 }]}
    testID="post-like-button"
  >
    <View style={[styles.content, { height: contentHeight }]}>
      <View style={[styles.iconSlot, { width: resolvedIconSlotSize, height: contentHeight }]} testID="post-like-icon-slot">
        <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
          <Path d={HEART_PATH} fill={liked ? iconColor : 'none'} stroke={iconColor} strokeWidth={liked ? 0.5 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <Text
        numberOfLines={1}
        style={[styles.count, { color: theme.colors.textMuted, fontSize: countFontSize ?? Math.max(10, size * 0.75), lineHeight }]}
        testID="post-like-count"
      >{countText}</Text>
    </View>
  </Pressable>
}

const styles = StyleSheet.create({
  touchTarget: { minWidth: 40, minHeight: 40, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  iconSlot: { alignItems: 'center', justifyContent: 'center' },
  count: { flexShrink: 0, includeFontPadding: false, textAlignVertical: 'center', fontVariant: ['tabular-nums'] },
})
