import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { File } from 'expo-file-system'
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from 'expo-audio'
import { StatusLine } from './ui'
import { useAppTheme } from '@/src/theme'

type Props = {
  userId: string
  contentId: string
  onBeforeRecording: () => void
  onBeforeUserPlayback: () => void
  registerStopPlayback: (stopper: () => void) => void
}

const RECORDING_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, directory: 'document' as const }

function storageKey(userId: string, contentId: string) {
  return `ecfc.cantonese-speaking.v1.${encodeURIComponent(userId)}.${encodeURIComponent(contentId)}`
}

export function LocalSpeakingPractice({ userId, contentId, onBeforeRecording, onBeforeUserPlayback, registerStopPlayback }: Props) {
  const theme = useAppTheme()
  const recorder = useAudioRecorder(RECORDING_OPTIONS)
  const player = useAudioPlayer(null, { updateInterval: 250 })
  const playerStatus = useAudioPlayerStatus(player)
  const key = useMemo(() => storageKey(userId, contentId), [contentId, userId])
  const [recordingUri, setRecordingUri] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const [permissionDenied, setPermissionDenied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recordingRef = useRef(false)
  const mounted = useRef(true)

  const stopPlayback = useCallback(() => {
    player.pause()
    void player.seekTo(0).catch(() => undefined)
  }, [player])

  useEffect(() => {
    registerStopPlayback(stopPlayback)
    return () => registerStopPlayback(() => undefined)
  }, [registerStopPlayback, stopPlayback])

  useEffect(() => {
    mounted.current = true
    void (async () => {
      try {
        const storedUri = await SecureStore.getItemAsync(key)
        if (!storedUri) return
        const file = new File(storedUri)
        if (!file.exists || file.size <= 0) {
          await SecureStore.deleteItemAsync(key)
          return
        }
        if (mounted.current) setRecordingUri(storedUri)
      } catch {
        if (mounted.current) setError('FILE_MISSING')
      }
    })()
    return () => { mounted.current = false }
  }, [key])

  const stopRecording = useCallback(async (save: boolean) => {
    if (!recordingRef.current) return
    recordingRef.current = false
    if (mounted.current) setRecording(false)
    try {
      await recorder.stop()
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: false })
      const nextUri = recorder.uri
      if (!save) return
      if (!nextUri) throw new Error('RECORDING_INVALID')
      const nextFile = new File(nextUri)
      if (!nextFile.exists || nextFile.size <= 0) throw new Error('RECORDING_INVALID')

      // Validate and persist the replacement before removing the old take.
      const oldUri = recordingUri
      await SecureStore.setItemAsync(key, nextUri)
      if (mounted.current) {
        setRecordingUri(nextUri)
        setError(null)
      }
      if (oldUri && oldUri !== nextUri) {
        try {
          const oldFile = new File(oldUri)
          if (oldFile.exists) oldFile.delete()
        } catch { /* A stale prior take is harmless; the new take is already safe. */ }
      }
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : ''
      if (mounted.current) setError(code === 'RECORDING_INVALID' ? 'RECORDING_INVALID' : 'RECORD_STOP_FAILED')
      // If a newly recorded file could not be committed, keep the previous URI.
      const failedUri = recorder.uri
      if (failedUri && failedUri !== recordingUri) {
        try { const file = new File(failedUri); if (file.exists) file.delete() } catch { /* Best-effort temporary file cleanup. */ }
      }
    }
  }, [key, recorder, recordingUri])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && recordingRef.current) void stopRecording(true)
      if (state !== 'active') stopPlayback()
    })
    return () => subscription.remove()
  }, [stopPlayback, stopRecording])

  useEffect(() => () => {
    if (recordingRef.current) void stopRecording(true)
    player.pause()
  }, [player, stopRecording])

  const startRecording = async () => {
    if (busy || recordingRef.current) return
    setBusy(true)
    setError(null)
    try {
      stopPlayback()
      onBeforeRecording()
      const permission = await AudioModule.requestRecordingPermissionsAsync()
      if (!permission.granted) {
        setPermissionDenied(true)
        setError('MIC_PERMISSION_DENIED')
        return
      }
      setPermissionDenied(false)
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: false })
      await recorder.prepareToRecordAsync()
      recorder.record()
      recordingRef.current = true
      setRecording(true)
    } catch {
      setError('RECORD_START_FAILED')
    } finally {
      setBusy(false)
    }
  }

  const playUserRecording = async () => {
    if (!recordingUri || recording || busy) return
    try {
      onBeforeUserPlayback()
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: false })
      player.replace({ uri: recordingUri })
      player.play()
      setError(null)
    } catch {
      setError('PLAYBACK_FAILED')
    }
  }

  const deleteRecording = () => {
    if (!recordingUri || recording || busy) return
    Alert.alert('删除我的录音', '确定删除这段跟读录音吗？', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => { void (async () => {
        stopPlayback()
        try {
          await SecureStore.deleteItemAsync(key)
          const file = new File(recordingUri)
          if (file.exists) file.delete()
          setRecordingUri(null)
          setError(null)
        } catch {
          setError('FILE_MISSING')
        }
      })() } },
    ])
  }

  const message = error === 'MIC_PERMISSION_DENIED' ? '需要麦克风权限才能跟读录音。你仍可继续听标准发音和学习课程。'
    : error === 'RECORD_START_FAILED' ? '录音未能开始，请重试。'
      : error === 'RECORD_STOP_FAILED' ? '录音未能保存，之前的录音仍保留。'
        : error === 'RECORDING_INVALID' ? '录音文件无效，之前的录音仍保留。'
          : error === 'PLAYBACK_FAILED' ? '无法播放这段录音，请重录。'
            : error === 'FILE_MISSING' ? '本地录音文件不存在，已清理无效记录。'
              : null

  return (
    <View style={[styles.container, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
      <Text style={[styles.label, { color: theme.colors.text }]}>我的录音</Text>
      <Text style={[styles.hint, { color: theme.colors.textMuted }]}>听听自己的录音，再和标准发音比较。录音仅保存在本机，不会上传。</Text>
      {recording ? <Text accessibilityLiveRegion="polite" style={[styles.recording, { color: theme.colors.danger }]}>● 正在录音</Text> : null}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => recording ? void stopRecording(true) : void startRecording()} style={[styles.button, { backgroundColor: theme.colors.text, opacity: busy ? 0.5 : 1 }]}>
          <Text style={{ color: theme.colors.background, fontWeight: '700' }}>{recording ? '结束录音' : recordingUri ? '重新录制' : '开始录音'}</Text>
        </Pressable>
        {recordingUri ? <>
          <Pressable accessibilityRole="button" disabled={recording || busy} onPress={() => void playUserRecording()} style={[styles.button, { borderColor: theme.colors.border, opacity: recording || busy ? 0.45 : 1 }]}>
            <Text style={{ color: theme.colors.text, fontWeight: '600' }}>{playerStatus.playing ? '正在播放我的录音' : '播放我的录音'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={recording || busy} onPress={deleteRecording} style={styles.deleteButton}>
            <Text style={{ color: theme.colors.danger, fontWeight: '600' }}>删除录音</Text>
          </Pressable>
        </> : null}
      </View>
      {permissionDenied ? <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()} style={styles.settingsLink}><Text style={{ color: theme.colors.accent, fontWeight: '600' }}>重新授权</Text></Pressable> : null}
      {message ? <StatusLine tone="danger">{message}</StatusLine> : null}
      {!recording && !busy && !recordingUri ? <StatusLine>尚未录制</StatusLine> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 14, gap: 9, marginTop: 14 },
  label: { fontSize: 15, fontWeight: '700' },
  hint: { fontSize: 12, lineHeight: 18 },
  recording: { fontSize: 13, fontWeight: '700' },
  actions: { gap: 8 },
  button: { minHeight: 42, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
  deleteButton: { minHeight: 36, justifyContent: 'center', alignItems: 'center' },
  settingsLink: { minHeight: 38, justifyContent: 'center', alignSelf: 'flex-start' },
})
