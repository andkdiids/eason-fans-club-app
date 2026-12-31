import { useRef, useState } from 'react'
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { formatPublicUid } from '@/src/lib/user-identity'
import { useAppTheme } from '@/src/theme'

export function AccountSwitcherSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useAppTheme()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { user, savedAccounts, activeAccountId, switchAccount, removeAccount, beginAddAccount, beginReloginAccount } = useAuth()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)

  const closeIfIdle = () => { if (!busyRef.current) onClose() }

  const selectAccount = async (accountId: string, needsRelogin?: boolean) => {
    setError(null)
    if (busyRef.current) return
    if (needsRelogin) {
      onClose()
      beginReloginAccount(accountId)
      router.push('/(auth)/login')
      return
    }
    if (accountId === activeAccountId) return
    busyRef.current = true
    setBusyId(accountId)
    try {
      await switchAccount(accountId)
      onClose()
    } catch {
      setError('暂时无法切换账号，请检查网络后重试。')
    } finally {
      busyRef.current = false
      setBusyId(null)
    }
  }

  const confirmRemove = (accountId: string) => {
    if (busyRef.current) return
    Alert.alert(
    '移除账号',
    '从此设备移除该账号？\n只移除此设备保存的登录状态，不会删除私家E院账号或账号数据。',
    [
      { text: '取消', style: 'cancel' },
      { text: '移除账号', style: 'destructive', onPress: () => {
        if (busyRef.current) return
        busyRef.current = true
        setBusyId(accountId)
        void removeAccount(accountId).catch(() => setError('暂时无法移除该账号，请稍后重试。')).finally(() => {
          busyRef.current = false
          setBusyId(null)
        })
      } },
    ],
    )
  }

  const addAccount = () => {
    if (busyRef.current) return
    if (savedAccounts.length >= 3) {
      setError('最多可保存 3 个账号，请先移除一个账号。')
      return
    }
    onClose()
    beginAddAccount()
    router.push('/(auth)/login')
  }

  return (
    <Modal animationType="slide" onRequestClose={closeIfIdle} statusBarTranslucent transparent visible={visible}>
      <View style={[styles.scrim, { backgroundColor: theme.colors.modalScrim }]}>
        <Pressable accessibilityLabel="关闭账号切换器" accessibilityRole="button" onPress={closeIfIdle} style={StyleSheet.absoluteFill} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="account-switcher-sheet">
          <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
          <View style={styles.headingRow}>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>切换账号</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="关闭账号切换器" disabled={Boolean(busyId)} onPress={closeIfIdle} style={styles.closeButton}>
              <Text style={[styles.closeText, { color: theme.colors.textMuted }]}>关闭</Text>
            </Pressable>
          </View>
          <ScrollView removeClippedSubviews={false} contentContainerStyle={styles.list}>
            {savedAccounts.slice(0, 3).map((account) => {
              const isCurrent = account.id === (activeAccountId || user?.id)
              const isBusy = busyId === account.id
              return (
                <View key={account.id} style={[styles.accountRow, { borderColor: theme.colors.border }]} testID={`saved-account-${account.id}`}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${account.nickname || '用户'}，UID ${formatPublicUid(account.uid)}${isCurrent ? '，当前' : ''}${account.needsRelogin ? '，需要重新登录' : ''}`} disabled={isCurrent || Boolean(busyId)} onPress={() => void selectAccount(account.id, account.needsRelogin)} style={styles.accountSelect}>
                    <View testID="saved-account-avatar-canvas" style={styles.avatarCanvas}><Avatar uid={account.uid} label={account.nickname} size={46} frameCanvasSize={62} uri={account.avatarUrl} /></View>
                    <View style={styles.identity}>
                      <Text numberOfLines={1} style={[styles.nickname, { color: theme.colors.text }]}>{account.nickname || '未设置昵称'}</Text>
                      <Text style={[styles.uid, { color: theme.colors.textMuted }]}>UID {formatPublicUid(account.uid)}</Text>
                      {account.needsRelogin ? <Text style={[styles.relogin, { color: theme.colors.danger }]}>需要重新登录</Text> : null}
                    </View>
                    {isBusy ? <ActivityIndicator color={theme.colors.accent} /> : isCurrent ? <Text style={[styles.current, { color: theme.colors.accent }]}>当前</Text> : null}
                  </Pressable>
                  {!isCurrent ? <Pressable accessibilityRole="button" accessibilityLabel={`移除${account.nickname || '账号'}`} disabled={Boolean(busyId)} onPress={() => confirmRemove(account.id)} style={[styles.removeButton, { opacity: busyId ? 0.45 : 1 }]}><Text style={[styles.removeText, { color: theme.colors.textMuted }]}>移除</Text></Pressable> : null}
                </View>
              )
            })}
            {savedAccounts.length === 0 ? <Text style={[styles.empty, { color: theme.colors.textMuted }]}>暂时没有其他已保存账号。</Text> : null}
          </ScrollView>
          {error ? <Text accessibilityLiveRegion="polite" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={Boolean(busyId)} onPress={addAccount} style={[styles.addButton, { borderColor: theme.colors.border, opacity: busyId ? 0.55 : 1 }]} testID="account-switcher-add">
            <Text style={[styles.addText, { color: theme.colors.accent }]}>{savedAccounts.length >= 3 ? '最多可添加 3 个账号' : '+ 添加账号'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '78%', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20, paddingTop: 10 },
  handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, marginBottom: 12 },
  headingRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontWeight: '700' },
  closeButton: { minWidth: 52, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  closeText: { fontSize: 14 },
  list: { paddingTop: 4, paddingBottom: 8 },
  accountRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, overflow: 'visible' },
  accountSelect: { minHeight: 78, flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, overflow: 'visible' },
  avatarCanvas: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  identity: { flex: 1, minWidth: 0, gap: 3 },
  nickname: { fontSize: 15, fontWeight: '600' },
  uid: { fontSize: 12 },
  relogin: { fontSize: 12 },
  current: { fontSize: 12, fontWeight: '600', marginRight: 8 },
  removeButton: { minWidth: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 12 },
  empty: { paddingVertical: 24, textAlign: 'center', fontSize: 14 },
  error: { paddingVertical: 8, fontSize: 13 },
  addButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, marginTop: 8 },
  addText: { fontSize: 15, fontWeight: '600' },
})
