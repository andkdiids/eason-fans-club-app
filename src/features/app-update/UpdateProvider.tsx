import {useNativePopupBlocker} from '@/src/lib/native-popup-priority'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { ActivityIndicator, AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'
import { getAndroidUpdateManifest } from './api'
import { UpdateController, type UpdateState } from './controller'
import { cleanupExpiredAndroidUpdates, prepareAndroidUpdate } from './download'
import { androidUpdateNative } from './native'
import { createAutoUpdateSessionGuard } from './auto-check-session'

const controller = new UpdateController({
  getInstalledVersion: androidUpdateNative.getInstalledVersion,
  getManifest: getAndroidUpdateManifest,
  prepareApk: prepareAndroidUpdate,
  canRequestInstall: androidUpdateNative.canRequestInstall,
  openInstallSettings: androidUpdateNative.openInstallSettings,
  openInstaller: androidUpdateNative.openInstaller,
})
const claimAutoUpdateCheckForSession = createAutoUpdateSessionGuard()

function formatApkSize(bytes: number) {
  const mib = bytes / (1024 * 1024)
  return `${mib >= 100 ? mib.toFixed(0) : mib.toFixed(1)} MiB`
}

type UpdateContextValue = { currentVersion: string | null; state: UpdateState; checkForUpdate: () => void; showDownloadStatus: () => void }
const UpdateContext = createContext<UpdateContextValue | null>(null)

export function useAppUpdate() {
  const value = useContext(UpdateContext)
  if (!value) throw new Error('useAppUpdate must be used within UpdateProvider')
  return value
}

export function UpdateProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState(controller.getState)
  const [completionNoticeVisible, setCompletionNoticeVisible] = useState(false)
  useNativePopupBlocker(state.visible||completionNoticeVisible)
  const completionNoticePending = useRef(false)
  const lastPhase = useRef(controller.getState().phase)
  useEffect(() => {
    const unsubscribe = controller.subscribe((next) => {
      setState(next)
      if (lastPhase.current === 'downloading' && next.phase === 'ready' && !next.visible) {
        if (AppState.currentState === 'active') setCompletionNoticeVisible(true)
        else completionNoticePending.current = true
      }
      if (next.phase === 'downloading') setCompletionNoticeVisible(false)
      lastPhase.current = next.phase
    })
    if (Platform.OS === 'android' && claimAutoUpdateCheckForSession()) {
      // Checking is a non-blocking cold-start task. Cache maintenance must not delay it.
      void controller.check('auto')
      void cleanupExpiredAndroidUpdates().catch(() => undefined)
    }
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void controller.refreshPermission()
        if (completionNoticePending.current) {
          completionNoticePending.current = false
          setCompletionNoticeVisible(true)
        }
      }
    })
    return () => { unsubscribe(); appState.remove() }
  }, [])
  const value = useMemo(() => ({
    currentVersion: state.installed?.versionName || null,
    state,
    checkForUpdate: () => { void controller.check('manual') },
    showDownloadStatus: () => { setCompletionNoticeVisible(false); controller.showDownloadStatus() },
  }), [state])

  return <UpdateContext.Provider value={value}>{children}<UpdateCompletionNotice
    visible={completionNoticeVisible}
    onView={() => { setCompletionNoticeVisible(false); controller.showDownloadStatus() }}
    onDismiss={() => setCompletionNoticeVisible(false)}
  /><UpdateDialog state={state} /></UpdateContext.Provider>
}

function UpdateCompletionNotice({ visible, onView, onDismiss }: { visible: boolean; onView: () => void; onDismiss: () => void }) {
  const theme = useAppTheme()
  if (!visible) return null
  return <View pointerEvents="box-none" style={styles.noticeHost}>
    <View accessibilityRole="summary" style={[styles.notice, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <View style={styles.noticeCopy}>
        <Text style={[styles.noticeTitle, { color: theme.colors.text }]}>更新包已准备好</Text>
        <Text style={[styles.body, { color: theme.colors.textMuted }]}>下载和安全校验已完成，可继续安装。</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="查看并安装更新" onPress={onView} style={[styles.noticeAction, { backgroundColor: theme.colors.accent }]}>
        <Text style={styles.primaryText}>查看更新</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="关闭更新完成提示" onPress={onDismiss} style={styles.noticeDismiss}>
        <Text style={{ color: theme.colors.textMuted }}>关闭</Text>
      </Pressable>
    </View>
  </View>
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

  return <Modal visible={state.visible} transparent animationType="fade" onRequestClose={() => downloading ? controller.hideDownloadDialog() : controller.dismiss()}>
    <View style={[styles.scrim, { backgroundColor: theme.colors.modalScrim }]}>
      <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
        {state.phase === 'up-to-date' ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>当前版本：{state.installed?.versionName}</Text> : null}
        {update && state.phase !== 'idle' && state.phase !== 'checking' && state.phase !== 'up-to-date' ? <>
          <Text style={[styles.version, { color: theme.colors.text }]}>ECFC {update.versionName}</Text>
          {update.size ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>安装包大小：{formatApkSize(update.size)}</Text> : null}
          <Text style={[styles.subtitle, { color: theme.colors.text }]}>更新内容</Text>
          <ScrollView style={styles.notes} nestedScrollEnabled>{update.releaseNotes.map((note, index) => <Text key={`${index}-${note}`} style={[styles.note, { color: theme.colors.textMuted }]}>• {note}</Text>)}</ScrollView>
        </> : null}
        {checking || downloading || installing ? <View style={styles.progressArea}>
          <View style={styles.progressRow}><ActivityIndicator color={theme.colors.accent} /><Text style={[styles.body, { color: theme.colors.textMuted }]}>{downloading ? (state.progress !== null ? `下载进度 ${state.progress}%` : '正在下载更新…') : '请稍候…'}</Text></View>
          {downloading ? <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: state.progress ?? 0 }} style={[styles.progressTrack, { backgroundColor: theme.colors.border }]}><View style={[styles.progressFill, { backgroundColor: theme.colors.accent, width: `${state.progress ?? 0}%` }]} /></View> : null}
        </View> : null}
        {permission ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>请在系统设置中允许私家E院安装未知应用，返回后可继续安装已下载的更新包。</Text> : null}
        {state.message ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>{state.message}</Text> : null}
        {downloading ? <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => controller.cancelDownload()} style={[styles.secondary, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>取消下载</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => controller.hideDownloadDialog()} style={[styles.primary, { backgroundColor: theme.colors.accent }]}><Text style={styles.primaryText}>后台下载</Text></Pressable>
        </View> : null}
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
  noticeHost: { position: 'absolute', top: 8, left: 16, right: 16, zIndex: 1000 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, elevation: 3 },
  noticeCopy: { flex: 1, gap: 3 },
  noticeTitle: { fontSize: 14, fontWeight: '700' },
  noticeAction: { minHeight: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 8, paddingHorizontal: 12 },
  noticeDismiss: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  scrim: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  dialog: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 20, gap: 12 },
  title: { fontSize: 18, fontWeight: '700' },
  version: { fontSize: 16, fontWeight: '600' },
  subtitle: { fontSize: 14, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 21 },
  notes: { maxHeight: 180 },
  note: { fontSize: 14, lineHeight: 22 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressArea: { gap: 10 },
  progressTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 6 },
  secondary: { minHeight: 44, minWidth: 78, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  primary: { minHeight: 44, minWidth: 96, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14 },
  primaryText: { color: '#FFFFFF', fontWeight: '600' },
})
