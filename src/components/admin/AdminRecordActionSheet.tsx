import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { nativeAdminScope, type AdminMobileModuleId } from '@/src/api/admin-center'
import { adminWorkbenchApi, profileSettings } from '@/src/api/admin-workbench'
import { useAuth } from '@/src/auth/AuthProvider'
import { AdminUserTimeline } from '@/src/components/admin/AdminUserTimeline'
import { AdminProfileIdentityFields, type ProfileIdentityOptions } from '@/src/components/admin/AdminProfileIdentityFields'
import { profileIdentityDraft } from '@/src/lib/admin-profile-identity'
import { useAppTheme } from '@/src/theme'

export type AdminActionKind = 'reward' | 'user-profile-save' | 'user-ban' | 'user-unban' | 'admin-save' | 'admin-remove' | 'refund' | 'verify-preview' | 'verify-redeem' | 'lyric-save' | 'lyric-delete' | 'badge-toggle' | 'badge-owners' | 'badge-grant' | 'badge-revoke' | 'topic-save' | 'feedback-status' | 'feedback-reply' | 'changelog-save' | 'changelog-publish' | 'changelog-delete' | 'campaign-status' | 'campaign-detail' | 'campaign-draws'

type Props = Readonly<{
  visible: boolean
  moduleId: AdminMobileModuleId
  title: string
  item: Record<string, unknown> | null
  detail: Record<string, unknown> | null
  draft: Record<string, string>
  busy: boolean
  error: string | null
  message: string | null
  permissions: string[]
  onChange: (key: string, value: string) => void
  onTogglePermission: (key: string) => void
  onAction: (action: AdminActionKind) => void
  onClose: () => void
}>

function text(value: unknown) {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  return ''
}

function detailEntries(item: Record<string, unknown> | null, detail: Record<string, unknown> | null) {
  const merged = { ...(item || {}), ...(detail || {}) }
  return Object.entries(merged).flatMap(([key, value]) => {
    if (key === 'profileOptions' || /password|secret|token|authorization|cookie|hash/i.test(key) || value == null) return []
    if (['id', 'User', 'Profile', 'author', 'user'].includes(key) && typeof value === 'object') return []
    const rendered = text(value) || (typeof value === 'object' ? JSON.stringify(value) : '')
    return rendered ? [[key, rendered.slice(0, 900)] as [string, string]] : []
  }).slice(0, 40)
}

export function AdminRecordActionSheet(props: Props) {
  const { visible, moduleId, title, item, detail, draft, busy, error, message, permissions, onChange, onTogglePermission, onAction, onClose } = props
  const theme = useAppTheme()
  const id = text(item?.id)
  const profileOptions = detail?.profileOptions as ProfileIdentityOptions | undefined
  const identityChanged = detail && Object.entries(profileIdentityDraft(detail)).some(([key, value]) => draft[key] !== undefined && draft[key] !== value)
  const { user, status } = useAuth()
  const accountId = status === 'authenticated' ? user?.id : undefined
  const [permissionOptions, setPermissionOptions] = useState<{ accountId: string; options: { key: string; label: string }[] } | null>(null)
  useEffect(() => {
    if (!visible || moduleId !== 'admins' || !accountId) return
    let active = true
    void adminWorkbenchApi.adminPermissionOptions().then(({ options }) => {
      if (active) setPermissionOptions({ accountId, options })
    }).catch(() => {
      if (active) setPermissionOptions(null)
    })
    return () => { active = false }
  }, [visible, moduleId, accountId])
  const assignable = permissionOptions?.accountId === accountId ? permissionOptions?.options : undefined
  const canEditAdmin = Boolean(assignable && id !== accountId && item?.role !== 'SUPER_ADMIN' &&
    (!id || (Array.isArray(item?.permissions) && item.permissions.every(key => assignable.some(option => option.key === key)))))
  const [timeline, setTimeline] = useState<{ accountId: string; targetId: string; days: number } | null>(null)
  const showTimeline = visible && moduleId === 'users' && status === 'authenticated'
    && timeline?.accountId === user?.id && timeline?.targetId === id
  const close = () => {
    if (showTimeline) setTimeline(null)
    else onClose()
  }
  const createMode = !id && (moduleId === 'entertainment' || moduleId === 'content' || moduleId === 'updates-feedback')
  const fields: { key: string; label: string; placeholder: string; multiline?: boolean; keyboardType?: 'default' | 'number-pad' }[] =
    moduleId === 'users' ? [
      ...(typeof detail?.updatedAt === 'string' ? [
        { key: 'nickname', label: '昵称', placeholder: '2–16 个字符' },
        { key: 'bio', label: '个人简介', placeholder: '最多 300 个字符', multiline: true },
      ] : []),
      { key: 'registrationFeeAmount', label: '挂号费奖励', placeholder: '正整数；留空为 0', keyboardType: 'number-pad' },
      { key: 'experienceAmount', label: '经验值奖励', placeholder: '正整数；留空为 0', keyboardType: 'number-pad' },
      { key: 'reason', label: '操作原因', placeholder: '必填，保留在操作记录中', multiline: true },
    ] : moduleId === 'materials' ? [
      { key: 'reason', label: '退款原因', placeholder: '必填', multiline: true },
      { key: 'verifyToken', label: '核销码', placeholder: '扫描或输入订单核销码' },
    ] : moduleId === 'entertainment' ? [
      { key: 'songTitle', label: '歌曲名称', placeholder: '必填' }, { key: 'albumTitle', label: '专辑名称', placeholder: '选填' },
      { key: 'text', label: '歌词短句', placeholder: '最多 80 字', multiline: true },
    ] : moduleId === 'badges' ? [
      { key: 'targetUid', label: '目标 UID', placeholder: '输入用户 UID', keyboardType: 'number-pad' },
      { key: 'reason', label: '操作原因', placeholder: '手动补发或撤销时必填', multiline: true },
    ] : moduleId === 'content' && nativeAdminScope.topics ? [
      { key: 'name', label: '话题名称', placeholder: '中文、英文、数字或下划线' },
      { key: 'description', label: '话题说明', placeholder: '选填', multiline: true },
    ] : moduleId === 'admins' ? [
      { key: 'adminUserId', label: '目标用户 ID', placeholder: '从用户搜索结果复制用户 ID' },
    ] : moduleId === 'updates-feedback' ? (text(item?.type) === 'UPDATE' || createMode ? [
      { key: 'title', label: '更新标题', placeholder: '必填' }, { key: 'content', label: '更新内容', placeholder: '至少 5 字', multiline: true },
    ] : [
      { key: 'reply', label: '回复内容', placeholder: '回复会发送给用户', multiline: true },
    ]) : []
  const entries = detailEntries(item, detail)

  return <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
    <View style={[styles.scrim, { backgroundColor: theme.colors.modalScrim }]}>
      <View style={[styles.sheet, { backgroundColor: theme.colors.surface }]}>
        <View style={styles.sheetHeader}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]} numberOfLines={2}>{showTimeline ? '用户操作记录' : title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={showTimeline ? '返回详情' : '关闭详情'} onPress={close} disabled={busy} style={styles.close}><Text style={{ color: theme.colors.textMuted, fontSize: 20 }}>{showTimeline ? '‹' : '×'}</Text></Pressable>
        </View>
        {showTimeline && timeline ? <>
          <View style={[styles.actions, { borderTopColor: theme.colors.border }]}>
            {[7, 30, 90].map(days => <Pressable key={days} accessibilityRole="button"
              accessibilityState={{ selected: timeline.days === days }}
              onPress={() => setTimeline({ ...timeline, days })}
              style={[styles.permission, { borderColor: theme.colors.border, backgroundColor: timeline.days === days ? theme.colors.surfaceMuted : 'transparent' }]}>
              <Text style={{ color: theme.colors.text }}>近 {days} 天</Text>
            </Pressable>)}
          </View>
          <AdminUserTimeline key={JSON.stringify([timeline.accountId, timeline.targetId, timeline.days])} userId={id} days={timeline.days} />
        </> : <>
        {error ? <Text accessibilityRole="alert" style={[styles.notice, { color: theme.colors.danger }]}>{error}</Text> : null}
        {message ? <Text style={[styles.notice, { color: theme.colors.success }]}>{message}</Text> : null}
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
          {moduleId === 'users' && status === 'authenticated' && user?.id && id ? <Action label="查看操作记录" busy={busy}
            onPress={() => setTimeline({ accountId: user.id, targetId: id, days: 30 })} /> : null}
          {moduleId === 'users' && profileOptions ? <AdminProfileIdentityFields key={id} options={profileOptions} draft={draft} busy={busy} onChange={onChange} /> : null}
          {moduleId === 'users' && typeof detail?.updatedAt === 'string' ? profileSettings.map(([key, label]) =>
            typeof detail[key] === 'boolean' ? <View key={key} style={styles.switchRow}>
              <Text style={[styles.label, { color: theme.colors.text }]}>{label}</Text>
              <Switch accessibilityLabel={label} disabled={busy} value={(draft[key] ?? String(detail[key])) === 'true'}
                onValueChange={value => onChange(key, String(value))} />
            </View> : null) : null}
          {entries.map(([key, value]) => <View key={key} style={[styles.detailRow, { borderBottomColor: theme.colors.border }]}><Text style={[styles.detailKey, { color: theme.colors.textMuted }]}>{key}</Text><Text selectable style={[styles.detailValue, { color: theme.colors.text }]}>{value}</Text></View>)}
          {moduleId === 'admins' ? <>
            <Text style={[styles.helper, { color: theme.colors.textMuted }]}>保存后将按所选项目更新权限；不能提升自己或修改无权管理的范围。</Text>
            {!canEditAdmin ? <Text style={{ color: theme.colors.textMuted }}>当前记录的权限不可编辑，或可分配权限尚未加载。</Text> : null}
            <View style={styles.permissions}>{assignable?.map(({ key, label }) => <Pressable key={key} accessibilityRole="checkbox" disabled={!canEditAdmin || busy} accessibilityState={{ checked: permissions.includes(key), disabled: !canEditAdmin || busy }} onPress={() => onTogglePermission(key)} style={[styles.permission, { borderColor: theme.colors.border, backgroundColor: permissions.includes(key) ? theme.colors.surfaceMuted : 'transparent' }]}><Text style={{ color: permissions.includes(key) ? theme.colors.text : theme.colors.textMuted }}>{permissions.includes(key) ? '✓ ' : ''}{label}</Text></Pressable>)}</View>
          </> : null}
          {fields.map((field) => <View key={field.key} style={styles.fieldBlock}><Text style={[styles.label, { color: theme.colors.text }]}>{field.label}</Text><TextInput accessibilityLabel={field.label} value={draft[field.key] || ''} onChangeText={(value) => onChange(field.key, value)} placeholder={field.placeholder} placeholderTextColor={theme.colors.textMuted} keyboardType={field.keyboardType || 'default'} multiline={field.multiline} maxLength={field.key === 'text' ? 80 : 2000} style={[styles.input, field.multiline && styles.multiline, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.background }]} /></View>)}
          {moduleId === 'entertainment' ? <View style={styles.switchRow}><Text style={[styles.label, { color: theme.colors.text }]}>在每日处方中启用</Text><Switch value={draft.enabled !== 'false'} onValueChange={(value) => onChange('enabled', String(value))} /></View> : null}
          {nativeAdminScope.topics && moduleId === 'content' && (id ? draft.isOfficial !== undefined : true) ? <View style={styles.switchRow}>
            <Text style={[styles.label, { color: theme.colors.text }]}>官方话题</Text>
            <Switch accessibilityLabel="官方话题" disabled={busy} value={draft.isOfficial === 'true'} onValueChange={value => onChange('isOfficial', String(value))} />
          </View> : null}
          {moduleId === 'updates-feedback' && text(item?.type) !== 'UPDATE' && !createMode ? <>
            <Text style={[styles.label, { color: theme.colors.text }]}>反馈状态</Text>
            <View style={styles.permissions}>{[['OPEN','待处理'],['PROCESSING','处理中'],['REPLIED','已回复'],['RESOLVED','已解决'],['CLOSED','已关闭']].map(([value,label]) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: draft.status === value }} onPress={() => onChange('status', value)} style={[styles.permission,{borderColor:theme.colors.border,backgroundColor:draft.status===value?theme.colors.surfaceMuted:'transparent'}]}><Text style={{color:draft.status===value?theme.colors.text:theme.colors.textMuted}}>{label}</Text></Pressable>)}</View>
          </> : null}
          {moduleId === 'updates-feedback' && (text(item?.type) === 'UPDATE' || createMode) ? <>
            <View style={styles.switchRow}><Text style={[styles.label, { color: theme.colors.text }]}>立即发布</Text><Switch value={draft.publishNow === 'true'} onValueChange={(value) => onChange('publishNow', String(value))} /></View>
            {id ? <View style={styles.permissions}>{[['DRAFT','草稿'],['PUBLISHED','已发布'],['UNPUBLISHED','已下架']].map(([value,label]) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: draft.status === value }} onPress={() => onChange('status', value)} style={[styles.permission,{borderColor:theme.colors.border,backgroundColor:draft.status===value?theme.colors.surfaceMuted:'transparent'}]}><Text style={{color:draft.status===value?theme.colors.text:theme.colors.textMuted}}>{label}</Text></Pressable>)}</View> : null}
          </> : null}
          {moduleId === 'badges' && detail ? <Text style={[styles.helper, { color: theme.colors.textMuted }]}>发放与撤销操作会再次确认，并保留操作记录。</Text> : null}
        </ScrollView>
        <View style={[styles.actions, { borderTopColor: theme.colors.border }]}>
          {moduleId === 'users' ? <>
            {typeof detail?.updatedAt === 'string' ? <Action label="保存资料" busy={busy}
              disabled={!id || (!identityChanged && draft.nickname === text(detail.nickname) && draft.bio === text(detail.bio)
                && !profileSettings.some(([key]) => draft[key] !== undefined && draft[key] !== String(detail[key])))}
              onPress={() => onAction('user-profile-save')} /> : null}
            <Action label="发放奖励" disabled={!draft.reason?.trim() || (!Number(draft.experienceAmount || 0) && !Number(draft.registrationFeeAmount || 0))} busy={busy} onPress={() => onAction('reward')} />
            {text(item?.status) === 'ACTIVE' ? <Action label="封禁账号" destructive disabled={!id || !draft.reason?.trim()} busy={busy} onPress={() => onAction('user-ban')} /> : null}
            {text(item?.status) === 'BANNED' ? <Action label="解除封禁" disabled={!id || !draft.reason?.trim()} busy={busy} onPress={() => onAction('user-unban')} /> : null}
          </> : null}
          {moduleId === 'admins' ? <><Action label="保存权限" disabled={!canEditAdmin || (!draft.adminUserId?.trim() && !id)} busy={busy} onPress={() => onAction('admin-save')} /><Action label="移除管理员" destructive disabled={!canEditAdmin || !id} busy={busy} onPress={() => onAction('admin-remove')} /></> : null}
          {moduleId === 'materials' ? <><Action label="查询核销码" disabled={!draft.verifyToken?.trim()} busy={busy} onPress={() => onAction('verify-preview')} /><Action label="确认核销" destructive disabled={!draft.verifyToken?.trim()} busy={busy} onPress={() => onAction('verify-redeem')} /><Action label="退款" destructive disabled={!id || !draft.reason?.trim()} busy={busy} onPress={() => onAction('refund')} /></> : null}
          {moduleId === 'entertainment' ? <><Action label={id ? '保存歌词' : '新增歌词'} disabled={!draft.songTitle?.trim() || !draft.text?.trim()} busy={busy} onPress={() => onAction('lyric-save')} /><Action label="删除歌词" destructive disabled={!id} busy={busy} onPress={() => onAction('lyric-delete')} /></> : null}
          {moduleId === 'badges' ? <><Action label="查看持有用户" disabled={!id} busy={busy} onPress={() => onAction('badge-owners')} /><Action label="启用状态切换" disabled={!id} busy={busy} onPress={() => onAction('badge-toggle')} /><Action label="发放勋章" disabled={!id || !draft.targetUid?.trim() || !draft.reason?.trim()} busy={busy} onPress={() => onAction('badge-grant')} /><Action label="撤销勋章" destructive disabled={!id || !draft.targetUid?.trim()} busy={busy} onPress={() => onAction('badge-revoke')} /></> : null}
          {nativeAdminScope.topics && moduleId === 'content' ? <Action label={id ? '保存话题' : '创建话题'} disabled={!draft.name?.trim()} busy={busy} onPress={() => onAction('topic-save')} /> : null}
          {moduleId === 'updates-feedback' ? (text(item?.type) === 'UPDATE' || createMode
            ? <><Action label={id ? '保存更新' : '创建更新'} disabled={!draft.title?.trim() || !draft.content?.trim()} busy={busy} onPress={() => onAction('changelog-save')} /><Action label="发布/下架" disabled={!id || !draft.status} busy={busy} onPress={() => onAction('changelog-publish')} /><Action label="删除草稿" destructive disabled={!id || draft.status !== 'DRAFT'} busy={busy} onPress={() => onAction('changelog-delete')} /></>
            : <><Action label="更新状态" disabled={!id || !draft.status} busy={busy} onPress={() => onAction('feedback-status')} /><Action label="发送回复" disabled={!id || !draft.reply?.trim()} busy={busy} onPress={() => onAction('feedback-reply')} /></>) : null}
        </View>
        </>}
      </View>
    </View>
  </Modal>
}

function Action({ label, disabled, busy, destructive, onPress }: Readonly<{ label: string; disabled?: boolean; busy: boolean; destructive?: boolean; onPress: () => void }>) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled || busy} onPress={onPress} style={[styles.action, { borderColor: destructive ? theme.colors.danger : theme.colors.border, opacity: disabled || busy ? 0.45 : 1 }]}><Text style={{ color: destructive ? theme.colors.danger : theme.colors.text, fontWeight: '600' }}>{busy ? '处理中…' : label}</Text></Pressable>
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingBottom: 18 },
  sheetHeader: { minHeight: 56, paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#8885', flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 17, fontWeight: '700' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 12 },
  notice: { paddingHorizontal: 16, paddingTop: 10, fontSize: 13 },
  detailRow: { paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, gap: 3 },
  detailKey: { fontSize: 11 },
  detailValue: { fontSize: 13, lineHeight: 18 },
  helper: { fontSize: 12, lineHeight: 18 },
  fieldBlock: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  switchRow: { minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  permissions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  permission: { minHeight: 40, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingHorizontal: 10, justifyContent: 'center' },
  actions: { maxHeight: 160, flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  action: { minHeight: 44, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, justifyContent: 'center', alignItems: 'center' },
})
