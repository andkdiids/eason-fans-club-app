import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { ActivityIndicator, AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'
import { getAndroidUpdateManifest } from './api'
import { UpdateController, type UpdateState } from './controller'
import { cleanupExpiredAndroidUpdates, prepareAndroidUpdate } from './download'
import { androidUpdateNative } from './native'

const controller = new UpdateController({
  getInstalledVersion: androidUpdateNative.getInstalledVersion,
  getManifest: getAndroidUpdateManifest,
  prepareApk: prepareAndroidUpdate,
  canRequestInstall: androidUpdateNative.canRequestInstall,
  openInstallSettings: androidUpdateNative.openInstallSettings,
  openInstaller: androidUpdateNative.openInstaller,
})
let autoCheckStarted = false

type UpdateContextValue = { currentVersion: string | null; checkForUpdate: () => void }
const UpdateContext = createContext<UpdateContextValue | null>(null)

export function useAppUpdate() {
  const value = useContext(UpdateContext)
  if (!value) throw new Error('useAppUpdate must be used within UpdateProvider')
  return value
}

export function UpdateProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState(controller.getState)
  useEffect(() => {
    const unsubscribe = controller.subscribe(setState)
    if (Platform.OS === 'android' && !autoCheckStarted) {
      autoCheckStarted = true
      void cleanupExpiredAndroidUpdates().catch(() => undefined).finally(() => controller.check('auto'))
    }
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') void controller.refreshPermission()
    })
    return () => { unsubscribe(); appState.remove() }
  }, [])
  const value = useMemo(() => ({
    currentVersion: state.installed?.versionName || null,
    checkForUpdate: () => { void controller.check('manual') },
  }), [state.installed?.versionName])

  return <UpdateContext.Provider value={value}>{children}<UpdateDialog state={state} /></UpdateContext.Provider>
}

function UpdateDialog({ state }: { state: UpdateState }) {
  const theme = useAppTheme()
  const update = state.update
  const checking = state.phase === 'checking'
  const downloading = state.phase === 'downloading'
  const installing = state.phase === 'installing'
  const permission = state.phase === 'permission'
  const ready = state.phase === 'ready'
  const title = checking ? '正在检查更新' : state.phase === 'up-to-date' ? '已是最新版本' :
    downloading ? '正在下载更新' : installing ? '正在打开安装程序' : permission ? '允许安装未知应用' : ready ? '更新包已准备好' :
      state.phase === 'error' ? (update ? '更新未完成' : '检查更新失败') : '发现新版本'

  return <Modal visible={state.visible} transparent animationType="fade" onRequestClose={() => controller.dismiss()}>
    <View style={[styles.scrim, { backgroundColor: theme.colors.modalScrim }]}>
      <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
        {state.phase === 'up-to-date' ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>当前版本：{state.installed?.versionName}</Text> : null}
        {update && (state.phase === 'available' || (state.phase === 'error' && update)) ? <>
          <Text style={[styles.version, { color: theme.colors.text }]}>ECFC {update.versionName}</Text>
          <Text style={[styles.subtitle, { color: theme.colors.text }]}>更新内容</Text>
          <ScrollView style={styles.notes} nestedScrollEnabled>{update.releaseNotes.map((note, index) => <Text key={`${index}-${note}`} style={[styles.note, { color: theme.colors.textMuted }]}>• {note}</Text>)}</ScrollView>
        </> : null}
        {checking || downloading || installing ? <View style={styles.progressRow}><ActivityIndicator color={theme.colors.accent} /><Text style={[styles.body, { color: theme.colors.textMuted }]}>{downloading ? (state.progress !== null ? `${state.progress}%` : '正在下载更新…') : '请稍候…'}</Text></View> : null}
        {permission ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>请在系统设置中允许私家E院安装未知应用，返回后可继续安装已下载的更新包。</Text> : null}
        {state.message ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>{state.message}</Text> : null}
        {!checking && !downloading && !installing ? <View style={styles.actions}>
          {!state.mandatory ? <Pressable accessibilityRole="button" onPress={() => controller.dismiss()} style={[styles.secondary, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>{update ? '稍后更新' : '关闭'}</Text></Pressable> : null}
          {state.phase === 'up-to-date' ? null : permission ? <>
            <Pressable accessibilityRole="button" onPress={() => void controller.openSettings()} style={[styles.secondary, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>前往设置</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => void controller.continueInstall()} style={[styles.primary, { backgroundColor: theme.colors.accent }]}><Text style={styles.primaryText}>继续安装</Text></Pressable>
          </> : ready ? <Pressable accessibilityRole="button" onPress={() => void controller.continueInstall()} style={[styles.primary, { backgroundColor: theme.colors.accent }]}><Text style={styles.primaryText}>继续安装</Text></Pressable> :
            <Pressable accessibilityRole="button" onPress={() => update ? void controller.downloadAndInstall() : void controller.check('manual')} style={[styles.primary, { backgroundColor: theme.colors.accent }]}><Text style={styles.primaryText}>{update && state.phase !== 'error' ? '立即更新' : '重试'}</Text></Pressable>}
        </View> : null}
      </View>
    </View>
  </Modal>
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  dialog: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 20, gap: 12 },
  title: { fontSize: 18, fontWeight: '700' },
  version: { fontSize: 16, fontWeight: '600' },
  subtitle: { fontSize: 14, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 21 },
  notes: { maxHeight: 180 },
  note: { fontSize: 14, lineHeight: 22 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 6 },
  secondary: { minHeight: 44, minWidth: 78, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  primary: { minHeight: 44, minWidth: 96, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14 },
  primaryText: { color: '#FFFFFF', fontWeight: '600' },
})
