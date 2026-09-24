import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'

export type CategoryTabItem = { key: string; label: string }

export function CategoryTabs({ items, selectedKey, onSelect, testID }: {
  items: CategoryTabItem[]
  selectedKey: string
  onSelect: (key: string) => void
  testID?: string
}) {
  const theme = useAppTheme()
  return <ScrollView horizontal style={styles.scroll} showsHorizontalScrollIndicator={false} testID={testID} contentContainerStyle={[styles.row, { paddingHorizontal: theme.spacing.pageHorizontal }]}>
    {items.map((item) => {
      const active = item.key === selectedKey
      return <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onSelect(item.key)} style={styles.item}>
        <Text style={[styles.label, { color: active ? theme.colors.text : theme.colors.textMuted, fontWeight: active ? '700' : '500' }]}>{item.label}</Text>
        <View style={[styles.indicator, { backgroundColor: active ? theme.colors.accent : 'transparent' }]} />
      </Pressable>
    })}
  </ScrollView>
}

const styles = StyleSheet.create({
  // A horizontal ScrollView defaults to flexGrow: 1; in a vertical page that
  // stretches each filter strip into the remaining screen height.
  scroll: { flexGrow: 0, flexShrink: 0 },
  row: { minHeight: 41, alignItems: 'stretch', gap: 22 },
  item: { minHeight: 41, justifyContent: 'space-between', alignItems: 'center', paddingTop: 11 },
  label: { fontSize: 13, lineHeight: 17 },
  indicator: { width: 18, height: 2 },
})
