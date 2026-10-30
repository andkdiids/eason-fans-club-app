import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'
import { useAppUpdate } from '@/src/features/app-update/UpdateProvider'

export default function ProfileSettingsScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const { currentVersion, state: updateState, checkForUpdate, showDownloadStatus } = useAppUpdate()
  const updateBusy = updateState.phase === 'downloading'
  const updateReady = updateState.phase === 'ready' || updateState.phase === 'permission'
  const updateDescription = updateBusy
    ? `正在后台下载${updateState.progress === null ? '…' : ` · ${updateState.progress}%`}`
    : updateReady ? '更新包已准备好 · 点击继续安装' : `当前版本 ${currentVersion || '暂不可用'}`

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
        {Platform.OS === 'android' ? <Pressable accessibilityRole="button" accessibilityLabel={updateBusy || updateReady ? '查看更新下载状态' : '检查更新'} onPress={updateBusy || updateReady ? showDownloadStatus : checkForUpdate} style={[styles.row, { borderBottomColor: theme.colors.border }]} testID="profile-settings-check-update">
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>检查更新</Text>
            <Text style={[styles.rowDescription, { color: theme.colors.textMuted }]}>{updateDescription}</Text>
          </View>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable> : null}
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowDescription: { fontSize: 12 },
  chevron: { fontSize: 24, marginLeft: 12 },
})
