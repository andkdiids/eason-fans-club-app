import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import Reanimated, { interpolateColor, useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { type ActiveTabKey } from '@/src/lib/active-pager-swipe'
import { useAppTheme } from '@/src/theme'

export const ACTIVE_TAB_DEFS: readonly { key: ActiveTabKey; label: string; icon: { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol } }[] = [
  { key: 'chat', label: '私信', icon: { ios: 'bubble.left', android: 'chat_bubble_outline', web: 'chat_bubble_outline' } },
  { key: 'friends', label: '好友', icon: { ios: 'person.2', android: 'people_outline', web: 'people_outline' } },
  { key: 'today', label: '今天只做一件事', icon: { ios: 'checkmark.circle', android: 'task_alt', web: 'task_alt' } },
  { key: 'new-life', label: '新生活', icon: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' } },
]

const REVIEW_TAB_DEF: (typeof ACTIVE_TAB_DEFS)[number] = { key: 'reviews', label: '审核中心', icon: { ios: 'checkmark.circle', android: 'task_alt', web: 'task_alt' } }

const AnimatedText = Reanimated.createAnimatedComponent(Text)

function AnimatedTabLabel({ label, index, pagerProgress, activeColor, inactiveColor }: {
  label: string
  index: number
  pagerProgress: SharedValue<number>
  activeColor: string
  inactiveColor: string
}) {
  const style = useAnimatedStyle(() => {
    const distance = Math.min(1, Math.abs(pagerProgress.value - index))
    return {
      color: interpolateColor(distance, [0, 1], [activeColor, inactiveColor]),
      opacity: 1 - distance * 0.22,
    }
  }, [activeColor, inactiveColor, index])
  return <AnimatedText numberOfLines={2} style={[styles.tabLabel, style]}>{label}</AnimatedText>
}

function AnimatedTabIcon({ icon, index, pagerProgress, activeColor, inactiveColor, active }: {
  icon: { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }
  index: number
  pagerProgress: SharedValue<number>
  activeColor: string
  inactiveColor: string
  active: boolean
}) {
  const style = useAnimatedStyle(() => {
    const distance = Math.min(1, Math.abs(pagerProgress.value - index))
    return { opacity: 1 - distance * 0.35 }
  }, [index])
  return <View style={styles.tabIconSlot}>
    <Reanimated.View style={style}>
      <SymbolView name={icon} tintColor={active ? activeColor : inactiveColor} size={20} />
    </Reanimated.View>
  </View>
}

export function ActiveTabsHeader({ activeTab, onTabChange, pagerProgress, hasReviews = false, pendingReviews = 0 }: {
  hasReviews?: boolean
  pendingReviews?: number
  activeTab: ActiveTabKey
  onTabChange: (key: ActiveTabKey) => void
  pagerProgress: SharedValue<number>
}) {
  const { colors } = useAppTheme()
  const [centers, setCenters] = useState<Partial<Record<ActiveTabKey, number>>>({})

  const definitions = hasReviews ? [REVIEW_TAB_DEF, ...ACTIVE_TAB_DEFS] : ACTIVE_TAB_DEFS
  const measured = definitions.map(item => centers[item.key])
  const tabCount = definitions.length
  const indicatorStyle = useAnimatedStyle(() => {
    const progress = Math.max(0, Math.min(tabCount - 1, pagerProgress.value))
    const index = Math.floor(progress)
    const left = measured[index]
    const right = measured[Math.min(index + 1, tabCount - 1)]
    if (left === undefined || right === undefined) return { opacity: 0 }
    return { opacity: 1, transform: [{ translateX: left + (right - left) * (progress - index) - 10 }] }
  }, [measured, tabCount])

  return <View
    style={[styles.tabs, { borderBottomColor: colors.border }]}
    testID="active-tabs-header"
  >
    {definitions.map((item, index) => (
      <Pressable
        key={item.key}
        onLayout={event => {
          const { x, width } = event.nativeEvent.layout
          const center = x + width / 2
          setCenters(current => current[item.key] === center ? current : { ...current, [item.key]: center })
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: item.key === activeTab }}
        accessibilityLabel={item.key === 'reviews' && pendingReviews > 0 ? `${item.label}，${pendingReviews} 项待审核` : item.label}
        onPress={() => onTabChange(item.key)}
        style={styles.tabAction}
        testID={`active-tab-${item.key}`}
      >
        <View>
          <AnimatedTabIcon icon={item.icon} index={index} pagerProgress={pagerProgress} activeColor={colors.accent} inactiveColor={colors.textMuted} active={item.key === activeTab} />
          {item.key === 'reviews' && pendingReviews > 0 ? <Text style={[styles.badge, { backgroundColor: colors.accent }]}>{pendingReviews > 99 ? '99+' : pendingReviews}</Text> : null}
        </View>
        <AnimatedTabLabel label={item.label} index={index} pagerProgress={pagerProgress} activeColor={colors.text} inactiveColor={colors.textMuted} />
      </Pressable>
    ))}
    <Reanimated.View pointerEvents="none" style={[styles.indicator, { backgroundColor: colors.accent }, indicatorStyle]} />
  </View>
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 6, paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth, position: 'relative' },
  tabAction: { flex: 1, minWidth: 0, minHeight: 60, paddingHorizontal: 2, paddingVertical: 3, alignItems: 'center', justifyContent: 'center' },
  tabIconSlot: { width: 26, height: 25, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  badge: { position: 'absolute', top: -4, left: 18, minWidth: 17, paddingHorizontal: 4, overflow: 'hidden', borderRadius: 10, color: '#fff', fontSize: 9, lineHeight: 16, fontWeight: '800', textAlign: 'center' },
  tabLabel: { fontSize: 11, lineHeight: 14, minHeight: 28, textAlign: 'center' },
  indicator: { position: 'absolute', bottom: 0, left: 0, width: 20, height: 2, borderRadius: 1 },
})
