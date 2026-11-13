import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import type { ActivityRedemptionEntitlement, ActivityRedemptionLookup, ActivityRedemptionSelection } from '../api/activity-admin'
import { canSelectRedemption, type RedemptionConfirmation } from '../lib/activity-redemption-selection'

const blue = '#176B9C'
function date(value: string | null) {
  if (!value) return '未设置'
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) ? parsed.toLocaleString('zh-CN', { hour12: false }) : '未设置'
}
export function entitlementStatus(item: ActivityRedemptionEntitlement) {
  if (item.prizeType === 'VIRTUAL') return item.fulfillmentStatus === 'FULFILLED' ? '已发放' : item.fulfillmentStatus === 'FAILED' ? '发放失败' : item.fulfillmentStatus === 'PENDING' ? '等待自动发放' : item.fulfillmentStatus === 'NOT_REQUIRED' ? '无需现场领取' : '发放状态待确认'
  if (item.status === 'REDEEMED') return '已领取 / 已核销'
  if (item.status === 'UNAVAILABLE') return '当前不可领取'
  return item.redemptionState === 'WAITING_FOR_CHECK_IN' ? '待签到后领取' : '待领取 / 待核销'
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={styles.card}><Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>{children}</View>
}
function Item({ item, chosen, disabled, onPress }: { item: ActivityRedemptionEntitlement; chosen: boolean; disabled: boolean; onPress: () => void }) {
  return <Pressable testID={`redemption-item-${item.type}-${item.id}`} accessibilityRole="checkbox" accessibilityState={{ checked: chosen, disabled }} disabled={disabled} onPress={onPress} style={[styles.item, chosen && styles.chosen]}>
    <View style={styles.grow}><Text style={styles.title}>{item.title}</Text><Text style={styles.muted}>数量：{item.quantity}{item.type === 'LOTTERY_PRIZE' ? ` · ${item.prizeType === 'VIRTUAL' ? '虚拟奖品' : '实体奖品'}` : ''}</Text>{item.subtitle ? <Text style={styles.muted}>{item.subtitle}</Text> : null}<Text style={styles.status}>{entitlementStatus(item)}</Text>{item.blockedReason ? <Text style={styles.muted}>{item.blockedReason}</Text> : null}</View>
    <Text style={styles.check}>{chosen ? '✓' : disabled ? '—' : '○'}</Text>
  </Pressable>
}
export function ActivityRedemptionDetails({ lookup, selected, busy, onToggle, onReview, onReset }: { lookup: ActivityRedemptionLookup; selected: readonly ActivityRedemptionSelection[]; busy: boolean; onToggle: (item: ActivityRedemptionEntitlement) => void; onReview: () => void; onReset: () => void }) {
  const insets = useSafeAreaInsets()
  const materials = lookup.entitlements.filter((item) => item.type === 'MATERIAL')
  const prizes = lookup.entitlements.filter((item) => item.type === 'LOTTERY_PRIZE')
  const checkins = lookup.entitlements.filter((item) => item.type === 'ACTIVITY_REGISTRATION')
  const row = (item: ActivityRedemptionEntitlement) => <Item key={`${item.type}:${item.id}`} item={item} chosen={selected.some((choice) => choice.type === item.type && choice.id === item.id)} disabled={busy || !canSelectRedemption(item, lookup, selected)} onPress={() => onToggle(item)} />
  return <View style={styles.details} testID="redemption-details">
    <Svg pointerEvents="none" width="100%" height={260} style={styles.gradient}><Defs><LinearGradient id="redemptionSky" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#CBEAFF" /><Stop offset="1" stopColor="#F5FAFF" /></LinearGradient></Defs><Rect width="100%" height={260} fill="url(#redemptionSky)" /></Svg>
    <ScrollView testID="redemption-details-scroll" contentContainerStyle={styles.content}>
      <Section title="活动信息">
        {lookup.activity.coverUrl ? <Image accessibilityLabel="活动封面" source={{ uri: lookup.activity.coverUrl }} style={styles.cover} /> : null}
        <Text style={styles.activityTitle}>{lookup.activity.title}</Text>
        <Text style={styles.muted}>活动时间：{date(lookup.activity.startsAt)}{lookup.activity.endsAt ? ` 至 ${date(lookup.activity.endsAt)}` : ''}</Text>
        <Text style={styles.muted}>活动地点：{[lookup.activity.locationName, lookup.activity.locationAddress].filter(Boolean).join(' · ') || '未设置'}</Text>
      </Section>
      <Section title="用户信息"><View style={styles.identity}>{lookup.user.avatarUrl ? <Image accessibilityLabel="用户头像" source={{ uri: lookup.user.avatarUrl }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback]}><Text style={styles.check}>院</Text></View>}<View style={styles.grow}><Text style={styles.activityTitle}>{lookup.user.nickname}</Text><Text style={styles.muted}>UID {lookup.user.uid}</Text></View></View><Text style={styles.muted}>报名状态：{lookup.registration.status === 'ACTIVE' ? '已报名' : '报名已取消'}</Text><Text style={styles.status}>签到状态：{lookup.registration.checkedInAt || lookup.registration.verifiedAt ? '已签到' : '待签到'}</Text></Section>
      <Section title="活动签到">{checkins.map(row)}</Section>
      <Section title="可领取物料">{materials.length ? materials.map(row) : <Text style={styles.muted}>暂无可领取物料</Text>}</Section>
      <Section title="中奖奖品">{prizes.length ? prizes.map(row) : <Text style={styles.muted}>未中奖</Text>}</Section>
    </ScrollView>
    <View testID="redemption-action-footer" style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}><Pressable accessibilityRole="button" accessibilityLabel="核对本次核销项目" disabled={busy || selected.length === 0} onPress={onReview} style={[styles.primary, (busy || selected.length === 0) && styles.disabled]}><Text style={styles.primaryText}>核对并确认核销（{selected.length}项）</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={onReset} style={styles.secondary}><Text style={styles.secondaryText}>取消并继续扫描</Text></Pressable></View>
  </View>
}
export function ActivityRedemptionConfirmation({ snapshot, busy, error, onCancel, onConfirm }: { snapshot: RedemptionConfirmation | null; busy: boolean; error: string | null; onCancel: () => void; onConfirm: () => void }) {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  return <Modal visible={snapshot !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!busy) onCancel() }}>
    <View style={[styles.backdrop, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <View accessibilityViewIsModal testID="redemption-confirmation" style={[styles.modal, { width: Math.min(width - 32, 480), maxHeight: height - insets.top - insets.bottom - 32 }]}>
        <Text accessibilityRole="header" style={styles.activityTitle}>确认核销</Text>
        <ScrollView testID="redemption-confirmation-scroll" style={styles.modalScroll} contentContainerStyle={styles.modalContent}>
          {snapshot ? <><Text style={styles.title}>{snapshot.user.nickname} · UID {snapshot.user.uid}</Text><Text style={styles.muted}>{snapshot.activity.title}</Text>{(['ACTIVITY_REGISTRATION', 'MATERIAL', 'LOTTERY_PRIZE'] as const).map((type) => {
            const items = snapshot.items.filter((item) => item.type === type)
            return <View key={type} style={styles.confirmGroup}><Text style={styles.sectionTitle}>{type === 'ACTIVITY_REGISTRATION' ? '本次签到项目' : type === 'MATERIAL' ? '本次核销物料' : '本次核销中奖奖品'}</Text>{items.length ? items.map((item) => <Text key={item.id} style={styles.muted}>{item.title} ×{item.quantity}</Text>) : <Text style={styles.muted}>无</Text>}</View>
          })}</> : null}
          {error ? <Text accessibilityRole="alert" testID="redemption-submit-error" style={styles.error}>{error}</Text> : null}
        </ScrollView>
        <View style={styles.modalButtons}><Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={[styles.secondary, styles.grow]}><Text style={styles.secondaryText}>再核对</Text></Pressable><Pressable testID="redemption-submit" accessibilityRole="button" accessibilityLabel="确认核销" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={onConfirm} style={[styles.primary, styles.grow, busy && styles.disabled]}>{busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>确认核销</Text>}</Pressable></View>
      </View>
    </View>
  </Modal>
}
const styles = StyleSheet.create({
  details: { flex: 1, width: '100%', backgroundColor: '#EAF5FF' }, content: { padding: 14, gap: 12, alignSelf: 'center', width: '100%', maxWidth: 640, paddingBottom: 24 },
  gradient: { position: 'absolute', top: 0, left: 0, right: 0 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 10, borderColor: '#D3E9F8', borderWidth: 1 }, sectionTitle: { color: blue, fontWeight: '700', fontSize: 15 }, activityTitle: { color: '#123C56', fontSize: 19, fontWeight: '700', lineHeight: 27 },
  title: { color: '#153B53', fontSize: 15, fontWeight: '600', lineHeight: 22 }, muted: { color: '#4D6B80', fontSize: 13, lineHeight: 21 }, status: { color: blue, fontSize: 13, fontWeight: '600' },
  grow: { flex: 1 }, cover: { width: '100%', aspectRatio: 1.8, borderRadius: 10 }, identity: { flexDirection: 'row', gap: 12, alignItems: 'center' }, avatar: { width: 52, height: 52, borderRadius: 26 }, avatarFallback: { backgroundColor: '#E1F1FF', alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#DCE9F1' }, chosen: { backgroundColor: '#EDF7FF', borderColor: '#4D9FCB' }, check: { color: blue, fontSize: 20 },
  footer: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#D3E9F8', padding: 12, gap: 3 }, primary: { minHeight: 48, borderRadius: 12, backgroundColor: blue, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }, primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 }, secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }, secondaryText: { color: blue, fontSize: 14 }, disabled: { opacity: 0.55 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,43,65,0.45)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, modal: { borderRadius: 20, padding: 18, backgroundColor: '#FFFFFF', gap: 12, flexShrink: 1 }, modalScroll: { flexShrink: 1 }, modalContent: { gap: 12 }, confirmGroup: { backgroundColor: '#F0F8FF', borderRadius: 10, padding: 12, gap: 6 }, modalButtons: { flexDirection: 'row', gap: 8 }, error: { color: '#AB2438', fontSize: 14, lineHeight: 21 },
})
