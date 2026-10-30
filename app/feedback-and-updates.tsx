import { randomUUID } from 'expo-crypto'
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import { useRef, useState } from 'react'
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { useAuth } from '@/src/auth/AuthProvider'
import { MOBILE_FEEDBACK_TYPES, submitMobileFeedback, type MobileFeedbackType } from '@/src/api/feedback'
import { useAppUpdate } from '@/src/features/app-update/UpdateProvider'
import { useAppTheme } from '@/src/theme'

export default function FeedbackAndUpdatesScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const { status: authStatus } = useAuth()
  const { currentVersion, state: updateState, checkForUpdate, showDownloadStatus } = useAppUpdate()
  const [type, setType] = useState<MobileFeedbackType>('SUGGESTION')
  const [content, setContent] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const submittingRef = useRef(false)
  const idempotencyKey = useRef(randomUUID())
  const updateBusy = updateState.phase === 'downloading'
  const updateReady = updateState.phase === 'ready' || updateState.phase === 'permission'
  const updateDescription = updateBusy
    ? `正在后台下载${updateState.progress === null ? '…' : ` · ${updateState.progress}%`}`
    : updateReady ? '更新包已准备好 · 点击继续安装' : `当前版本 ${currentVersion || Constants.expoConfig?.version || '暂不可用'}`

  const submit = async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setMessage(null)
    setSuccess(false)
    try {
      await submitMobileFeedback({
        type,
        content,
        idempotencyKey: idempotencyKey.current,
        environment: {
          versionName: Constants.expoConfig?.version || '暂不可用',
          versionCode: typeof Constants.expoConfig?.android?.versionCode === 'number' ? Constants.expoConfig.android.versionCode : null,
          platform: 'android',
          androidVersion: Device.osVersion || null,
          deviceModel: Device.modelName || null,
        },
      })
      setSuccess(true)
      setMessage('感谢你的反馈')
      setContent('')
      idempotencyKey.current = randomUUID()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '提交失败，请稍后重试。')
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return <Screen>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回设置" hitSlop={8} onPress={() => router.back()} style={styles.headerButton}><Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text></Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>反馈与更新</Text>
        <View style={styles.headerButton} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.section, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.title, { color: theme.colors.text }]}>意见反馈</Text>
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>帮助我们改进私家E院</Text>
          <View style={styles.categoryRow}>
            {MOBILE_FEEDBACK_TYPES.map((item) => <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: type === item.value }} onPress={() => setType(item.value)} style={[styles.category, { borderColor: type === item.value ? theme.colors.accent : theme.colors.border, backgroundColor: type === item.value ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: type === item.value ? theme.colors.accent : theme.colors.textMuted, fontSize: 12, fontWeight: '600' }}>{item.label}</Text></Pressable>)}
          </View>
          <TextInput
            accessibilityLabel="反馈内容"
            editable={authStatus === 'authenticated' && !submitting}
            multiline
            maxLength={2000}
            onChangeText={(value) => { setContent(value); setSuccess(false); setMessage(null) }}
            placeholder="请描述你遇到的问题或建议（至少 10 个字）"
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.background }]}
            textAlignVertical="top"
            value={content}
          />
          <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{content.trim().length} / 2000</Text>
          <Text style={[styles.environmentHint, { color: theme.colors.textMuted }]}>提交时会附带 App 版本、Android 版本和设备型号，不会收集设备唯一标识。</Text>
          {authStatus !== 'authenticated' ? <Text style={[styles.hint, { color: theme.colors.textMuted }]}>请登录后提交反馈。</Text> : null}
          {message ? <Text accessibilityRole={success ? 'summary' : undefined} style={[styles.message, { color: success ? theme.colors.success : theme.colors.danger }]}>{message}</Text> : null}
          <Pressable accessibilityRole="button" disabled={submitting || authStatus !== 'authenticated'} onPress={() => void submit()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: submitting || authStatus !== 'authenticated' ? 0.55 : 1 }]}>
            {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryLabel}>提交反馈</Text>}
          </Pressable>
        </View>
        {Platform.OS === 'android' ? <View style={[styles.section, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.title, { color: theme.colors.text }]}>检查更新</Text>
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>{updateDescription}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={updateBusy || updateReady ? '查看更新下载状态' : '检查更新'} onPress={updateBusy || updateReady ? showDownloadStatus : checkForUpdate} style={[styles.secondaryButton, { borderColor: theme.colors.border }]} testID="feedback-and-updates-check">
            <Text style={[styles.secondaryLabel, { color: theme.colors.accent }]}>{updateBusy ? '查看下载进度' : updateReady ? '继续安装' : '检查更新'}</Text>
          </Pressable>
        </View> : null}
      </ScrollView>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  content: { padding: 16, gap: 14 },
  section: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 16, gap: 10 },
  title: { fontSize: 17, fontWeight: '700' },
  hint: { fontSize: 13, lineHeight: 20 },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  category: { minHeight: 36, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  input: { minHeight: 144, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, lineHeight: 21 },
  counter: { alignSelf: 'flex-end', fontSize: 11, marginTop: -6 },
  environmentHint: { fontSize: 11, lineHeight: 17 },
  message: { fontSize: 13, lineHeight: 18 },
  primaryButton: { minHeight: 46, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  primaryLabel: { color: '#fff', fontSize: 15, fontWeight: '700' },
  secondaryButton: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  secondaryLabel: { fontSize: 14, fontWeight: '700' },
})
