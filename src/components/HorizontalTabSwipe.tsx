import { useMemo, type ReactNode } from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { horizontalTabDestination } from '@/src/lib/horizontal-tab-swipe'

/** Attach to the list viewport (not horizontally scrollable filters or inputs).
 * Native activation offsets leave vertical scrolling and child taps untouched. */
export function HorizontalTabSwipe({ index, count, onChange, enabled = true, style, children }: {
  index: number
  count: number
  onChange: (index: number) => void
  enabled?: boolean
  style?: StyleProp<ViewStyle>
  children: ReactNode
}) {
  const pan = useMemo(() => Gesture.Pan()
    .enabled(enabled && count > 1)
    .activeOffsetX([-22, 22])
    .failOffsetY([-14, 14])
    .maxPointers(1)
    .runOnJS(true)
    .onEnd((event, success) => {
      if (!success) return
      const next = horizontalTabDestination(index, count, event.translationX, event.translationY)
      if (next !== index) onChange(next)
    }), [count, enabled, index, onChange])

  return <GestureDetector gesture={pan} touchAction="pan-y">
    <View collapsable={false} style={style}>{children}</View>
  </GestureDetector>
}
