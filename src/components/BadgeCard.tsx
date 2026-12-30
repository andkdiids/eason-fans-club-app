import { Pressable, StyleSheet, Text, View } from 'react-native'
import { BadgeImage } from '@/src/components/BadgeImage'
import { badgeStatusLabel, formatBadgeProgress, canEquipBadge } from '@/src/lib/badges'
import { getBadgeRarityLabel } from '@/src/lib/angel-gift-material'
import type { Badge } from '@/src/types/badges'
import { useAppTheme } from '@/src/theme'

type BadgeCardProps = {
  badge: Badge
  onPress: () => void
  onToggleEquip?: () => void
  actionPending?: boolean
  compact?: boolean
}

export function BadgeCard({ badge, onPress, onToggleEquip, actionPending = false, compact = false }: BadgeCardProps) {
  const theme = useAppTheme()
  const progress = formatBadgeProgress(badge.progress)
  const canToggle = Boolean(onToggleEquip && (badge.isEquipped || canEquipBadge(badge)))

  return (
    <View style={[styles.card, compact && styles.compactCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.main}>
        <BadgeImage badge={badge} size={compact ? 45 : 58} />
        <View style={styles.body}>
          <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>{badge.name}</Text>
          <Text style={[styles.meta, { color: badge.status === 'OBTAINED' ? theme.colors.success : theme.colors.textMuted }]}>{badgeStatusLabel(badge)}{badge.rarity ? ` · ${getBadgeRarityLabel(badge.rarity)}` : ''}</Text>
          {badge.series && !compact ? <Text numberOfLines={1} style={[styles.meta, { color: theme.colors.textMuted }]}>系列：{badge.series.name}</Text> : null}
          {progress ? <Text style={[styles.progress, { color: theme.colors.accent }]}>进度 {progress}</Text> : null}
        </View>
        <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
      </Pressable>
      {canToggle ? <Pressable accessibilityRole="button" disabled={actionPending} onPress={onToggleEquip} style={[styles.action, { borderColor: theme.colors.accent, opacity: actionPending ? 0.5 : 1 }]}><Text style={{ color: theme.colors.accent, fontSize: 12, fontWeight: '700' }}>{actionPending ? '…' : badge.isEquipped ? '取消佩戴' : '佩戴'}</Text></Pressable> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 4, padding: 10, gap: 10 },
  compactCard: { paddingVertical: 6, paddingHorizontal: 8, borderRadius: 6 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  body: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontWeight: '800' },
  meta: { marginTop: 3, fontSize: 12 },
  progress: { marginTop: 4, fontSize: 12, fontWeight: '700' },
  chevron: { fontSize: 24, lineHeight: 26 },
  action: { paddingHorizontal: 9, paddingVertical: 7, borderWidth: 1, borderRadius: 3 },
})
