import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useEffect, useState } from 'react'
import { browsingCacheSize, clearBrowsingImageCache } from '@/src/lib/public-image-cache'
import { useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { NotificationSettingsRow } from '@/src/features/push-notifications/NotificationPermissionUI'
import { useAppTheme } from '@/src/theme'
import { useAuth } from '@/src/auth/AuthProvider'

export default function ProfileSettingsScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const { signOut } = useAuth()
  const [signingOut, setSigningOut] = useState(false)
  const [confirmLogoutVisible, setConfirmLogoutVisible] = useState(false)
  const [cacheDialog, setCacheDialog] = useState(false)
  const [cacheBusy, setCacheBusy] = useState(false)
  const [cacheSize, setCacheSize] = useState(browsingCacheSize)
  const [cacheNotice, setCacheNotice] = useState('')
  useEffect(() => { if (!cacheNotice) return; const id=setTimeout(() => setCacheNotice(''),3500); return () => clearTimeout(id) }, [cacheNotice])
  const mb=(bytes: number) => `${(bytes / (1024*1024)).toFixed(1)} MB`
  const clearCache = async () => {
    if (cacheBusy) return
    setCacheBusy(true)
    try { const result = await clearBrowsingImageCache(); setCacheSize(browsingCacheSize()); setCacheDialog(false); setCacheNotice(`已清理 ${mb(result.freed)}${result.skipped ? ' · 使用中的素材已保留' : ''}`) }
    catch { setCacheSize(browsingCacheSize()); setCacheNotice('请稍后再试') }
    finally { setCacheBusy(false) }
  }

  const confirmSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      const nextStatus = await signOut()
      setConfirmLogoutVisible(false)
      router.replace(nextStatus === 'authenticated' ? '/(tabs)' : '/(auth)/login')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <Screen>
      <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="返回个人主页" hitSlop={8} onPress={() => router.back()} style={styles.headerButton}><Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text></Pressable>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>设置</Text>
          <View style={styles.headerButton} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="账号与安全" onPress={() => router.push('/account-security')} style={[styles.row, { borderBottomColor: theme.colors.border }]} testID="profile-settings-account-security">
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>账号与安全</Text>
            <Text style={[styles.rowDescription, { color: theme.colors.textMuted }]}>管理密码与账号验证方式</Text>
          </View>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="隐私设置" onPress={() => router.push('/profile-privacy')} style={[styles.row, { borderBottomColor: theme.colors.border }]} testID="profile-settings-privacy">
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>隐私设置</Text>
            <Text style={[styles.rowDescription, { color: theme.colors.textMuted }]}>管理个人主页内容的可见范围</Text>
          </View>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="头像框" onPress={()=>router.push('/avatar-frames')} style={[styles.row,{borderBottomColor:theme.colors.border}]}><View style={styles.rowCopy}><Text style={[styles.rowTitle,{color:theme.colors.text}]}>头像框</Text><Text style={[styles.rowDescription,{color:theme.colors.textMuted}]}>我的头像框 · 领取与兑换</Text></View><Text style={[styles.chevron,{color:theme.colors.textMuted}]}>›</Text></Pressable>
        <NotificationSettingsRow />
        <Pressable accessibilityRole="button" accessibilityLabel="反馈与更新" onPress={() => router.push('/feedback-and-updates')} style={[styles.row, { borderBottomColor: theme.colors.border }]} testID="profile-settings-feedback-updates">
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>反馈与更新</Text>
            <Text style={[styles.rowDescription, { color: theme.colors.textMuted }]}>意见反馈 · 检查 App 更新</Text>
          </View>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="清除缓存" onPress={() => { setCacheSize(browsingCacheSize()); setCacheDialog(true) }} style={[styles.row, { borderBottomColor: theme.colors.border }]} testID="profile-settings-clear-cache">
          <View style={styles.rowCopy}><Text style={[styles.rowTitle, { color: theme.colors.text }]}>清除缓存</Text><Text style={[styles.rowDescription, { color: theme.colors.textMuted }]}>已浏览的临时图片</Text></View><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{mb(cacheSize)}</Text><Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable>
        <View style={styles.bottomSpacer} />
        <Pressable accessibilityRole="button" accessibilityLabel="退出登录" disabled={signingOut} onPress={() => setConfirmLogoutVisible(true)} style={[styles.logoutRow, { borderTopColor: theme.colors.border, opacity: signingOut ? 0.6 : 1 }]} testID="profile-settings-logout">
          <Text style={[styles.logoutText, { color: theme.colors.danger }]}>{signingOut ? '正在退出…' : '退出登录'}</Text>
        </Pressable>
      </View>
      <Modal visible={cacheDialog} transparent animationType="fade" onRequestClose={() => { if (!cacheBusy) setCacheDialog(false) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭清理缓存确认" onPress={() => { if (!cacheBusy) setCacheDialog(false) }} style={styles.modalBackdrop}>
          <Pressable accessibilityViewIsModal onPress={event => event.stopPropagation()} style={[styles.logoutDialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <Text style={[styles.dialogTitle, { color: theme.colors.text, textAlign: 'center' }]}>清除浏览缓存</Text>
            <Text style={[styles.dialogMessage, { color: theme.colors.textMuted, textAlign: 'center' }]}>清理已浏览的临时图片（{mb(cacheSize)}）。头像、勋章、内置素材、游戏素材及个人设置不会被清除。</Text>
            <View style={styles.dialogActions}>
              <Pressable accessibilityRole="button" disabled={cacheBusy} onPress={() => setCacheDialog(false)} style={[styles.dialogButton,styles.cancelButton,{ backgroundColor:theme.colors.surfaceMuted,borderColor:theme.colors.border }]}><Text style={[styles.dialogButtonText,{color:theme.colors.text}]}>取消</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={cacheBusy} onPress={() => void clearCache()} style={[styles.dialogButton,{backgroundColor:theme.colors.accent}]}><Text style={[styles.dialogButtonText,{color:theme.colors.background}]}>{cacheBusy ? '清理中' : '确认清理'}</Text></Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      {cacheNotice ? <View pointerEvents="none" style={styles.cacheNoticeHost}><Text style={[styles.cacheNotice,{backgroundColor:theme.colors.surface,color:theme.colors.text,borderColor:theme.colors.border}]}>{cacheNotice}</Text></View> : null}
      <Modal visible={confirmLogoutVisible} transparent animationType="fade" onRequestClose={() => setConfirmLogoutVisible(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭退出登录确认" onPress={() => setConfirmLogoutVisible(false)} style={styles.modalBackdrop}>
          <Pressable accessibilityViewIsModal onPress={(event) => event.stopPropagation()} style={[styles.logoutDialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="profile-settings-logout-dialog">
            <Text accessibilityRole="header" style={[styles.dialogTitle, { color: theme.colors.text }]}>退出登录</Text>
            <Text style={[styles.dialogMessage, { color: theme.colors.textMuted }]}>确定要退出当前账号吗？</Text>
            <View style={styles.dialogActions}>
              <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => setConfirmLogoutVisible(false)} style={[styles.dialogButton, styles.cancelButton, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]} testID="profile-settings-logout-cancel">
                <Text style={[styles.dialogButtonText, { color: theme.colors.text }]}>取消</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => void confirmSignOut()} style={[styles.dialogButton, { backgroundColor: theme.colors.danger, opacity: signingOut ? 0.6 : 1 }]} testID="profile-settings-logout-confirm">
                <Text style={[styles.dialogButtonText, { color: theme.colors.surface }]}>{signingOut ? '正在退出…' : '退出登录'}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  cacheNoticeHost: { position:'absolute',top:0,bottom:0,left:0,right:0,alignItems:'center',justifyContent:'center' }, cacheNotice: { borderWidth:StyleSheet.hairlineWidth,borderRadius:10,paddingHorizontal:16,paddingVertical:12,fontSize:13,fontWeight:'600' },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowDescription: { fontSize: 12 },
  chevron: { fontSize: 24, marginLeft: 12 },
  bottomSpacer: { flex: 1 },
  logoutRow: { minHeight: 60, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth },
  logoutText: { fontSize: 15, fontWeight: '600' },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.45)' },
  logoutDialog: { width: '100%', maxWidth: 400, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 20, gap: 12 },
  dialogTitle: { fontSize: 18, fontWeight: '700' },
  dialogMessage: { fontSize: 14, lineHeight: 21 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  dialogButton: { minWidth: 104, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 8 },
  cancelButton: { borderWidth: StyleSheet.hairlineWidth },
  dialogButtonText: { fontSize: 14, fontWeight: '700' },
})
