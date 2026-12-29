import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { randomUUID } from 'expo-crypto'
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as ImagePicker from 'expo-image-picker'
import { useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { useAuth } from '@/src/auth/AuthProvider'
import { getMobileFeedbackImageErrorMessage, getMobileFeedbackSubmitErrorMessage, MOBILE_FEEDBACK_MAX_ATTACHMENTS, MOBILE_FEEDBACK_TYPES, submitMobileFeedback, uploadMobileFeedbackImage, type MobileFeedbackType } from '@/src/api/feedback'
import { canSubmitMobileFeedback, mobileFeedbackLengthHint, mobileFeedbackTextLength } from '@/src/lib/mobile-feedback-validation'
import { useAppUpdate } from '@/src/features/app-update/UpdateProvider'
import { useAppTheme } from '@/src/theme'

type FeedbackImage = { id: string; uri: string; name: string; mimeType: string; state: 'uploading' | 'ready' | 'failed'; url?: string; uploadedMimeType?: string; error?: string }

function feedbackImageType(asset: ImagePicker.ImagePickerAsset) {
  if (asset.mimeType) return asset.mimeType
  const path = asset.uri.toLowerCase()
  if (path.endsWith('.png')) return 'image/png'
  if (path.endsWith('.webp')) return 'image/webp'
  if (path.endsWith('.gif')) return 'image/gif'
  if (path.endsWith('.heic') || path.endsWith('.heif')) return 'image/heic'
  return 'image/jpeg'
}

function feedbackImageName(asset: ImagePicker.ImagePickerAsset) {
  return asset.fileName || asset.uri.split('/').pop()?.split('?')[0] || `feedback-${Date.now()}.jpg`
}

export default function FeedbackAndUpdatesScreen() {
  const { activeAccountId, sessionGeneration } = useAuth()
  return <FeedbackAndUpdatesContent key={JSON.stringify([activeAccountId, sessionGeneration])} />
}

function FeedbackAndUpdatesContent() {
  const router = useRouter()
  const theme = useAppTheme()
  const { status: authStatus } = useAuth()
  const { currentVersion, state: updateState, checkForUpdate, showDownloadStatus } = useAppUpdate()
  const [ownerGeneration] = useState(() => apiClient.getSessionGeneration())
  const isCurrent = () => ownerGeneration === apiClient.getSessionGeneration()
  const [type, setType] = useState<MobileFeedbackType>('SUGGESTION')
  const [content, setContent] = useState('')
  const [attachments, setAttachments] = useState<FeedbackImage[]>([])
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

  const uploadImage = async (item: FeedbackImage) => {
    if (!isCurrent()) return
    setAttachments((current) => current.map((image) => image.id === item.id ? { ...image, state: 'uploading', error: undefined } : image))
    try {
      const uploaded = await uploadMobileFeedbackImage(item.uri, item.name, item.mimeType)
      if (!isCurrent()) return
      setAttachments((current) => current.map((image) => image.id === item.id ? { ...image, state: 'ready', url: uploaded.url, uploadedMimeType: uploaded.mimeType } : image))
    } catch (error) {
      setAttachments((current) => current.map((image) => image.id === item.id ? { ...image, state: 'failed', error: getMobileFeedbackImageErrorMessage(error) } : image))
    }
  }

  const chooseImages = async () => {
    if (submitting || !isCurrent()) return
    const room = MOBILE_FEEDBACK_MAX_ATTACHMENTS - attachments.length
    if (room <= 0) return
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!isCurrent()) return
      if (!permission.granted) {
        Alert.alert('需要照片权限', '允许访问照片后，才能把图片附加到反馈。')
        return
      }
      const selection = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 1 })
      if (!isCurrent() || selection.canceled || !selection.assets.length) return
      const selected = selection.assets.slice(0, room).map((asset) => ({
        id: randomUUID(), uri: asset.uri, name: feedbackImageName(asset), mimeType: feedbackImageType(asset), state: 'uploading' as const,
      }))
      setAttachments((current) => [...current, ...selected])
      selected.forEach((image) => void uploadImage(image))
    } catch (error) {
      setMessage(getUserFacingErrorMessage(error, '无法选择图片，请稍后重试。'))
    }
  }

  const readyAttachments = attachments.flatMap((image) => image.state === 'ready' && image.url ? [{ url: image.url, mimeType: image.uploadedMimeType || image.mimeType }] : [])
  const attachmentsBusy = attachments.some((image) => image.state === 'uploading')
  const attachmentsFailed = attachments.some((image) => image.state === 'failed')
  const contentLength = mobileFeedbackTextLength(content)
  const canSubmitFeedback = canSubmitMobileFeedback(content, readyAttachments.length)
  const lengthHint = mobileFeedbackLengthHint(content, attachments.length)
  const submitDisabledReason = authStatus !== 'authenticated'
    ? '请登录后提交反馈。'
    : attachmentsBusy
      ? '图片上传中…'
      : attachmentsFailed
        ? '图片上传失败，请重试或移除图片。'
        : lengthHint

  const submit = async () => {
    if (submittingRef.current || !isCurrent()) return
    submittingRef.current = true
    setSubmitting(true)
    setMessage(null)
    setSuccess(false)
    try {
      await submitMobileFeedback({
        type,
        content,
      attachments: readyAttachments,
        idempotencyKey: idempotencyKey.current,
        environment: {
          versionName: Constants.expoConfig?.version || '暂不可用',
          versionCode: typeof Constants.expoConfig?.android?.versionCode === 'number' ? Constants.expoConfig.android.versionCode : null,
          platform: 'android',
          androidVersion: Device.osVersion || null,
          deviceModel: Device.modelName || null,
        },
      })
      if (!isCurrent()) return
      setSuccess(true)
      setMessage('感谢你的反馈')
      setContent('')
      setAttachments([])
      idempotencyKey.current = randomUUID()
    } catch (error) {
      setMessage(getMobileFeedbackSubmitErrorMessage(error))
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
            placeholder="问题描述（可选；也可以只提交图片）"
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.background }]}
            textAlignVertical="top"
            value={content}
          />
          <View style={styles.counterRow}>
            {lengthHint ? <Text accessibilityLiveRegion="polite" style={[styles.lengthHint, { color: theme.colors.textMuted }]}>{lengthHint}</Text> : <View style={styles.lengthHint} />}
            <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{contentLength} / 2000</Text>
          </View>
          <View style={styles.attachmentsSection}>
            <View style={styles.attachmentsHeader}>
              <Text style={[styles.hint, { color: theme.colors.textMuted }]}>添加图片 {attachments.length}/{MOBILE_FEEDBACK_MAX_ATTACHMENTS}</Text>
              <Pressable accessibilityRole="button" disabled={submitting || attachments.length >= MOBILE_FEEDBACK_MAX_ATTACHMENTS} onPress={() => void chooseImages()} style={[styles.chooseImagesButton, { borderColor: theme.colors.border, opacity: attachments.length >= MOBILE_FEEDBACK_MAX_ATTACHMENTS ? 0.5 : 1 }]}>
                <Text style={{ color: theme.colors.accent, fontWeight: '700' }}>选择图片</Text>
              </Pressable>
            </View>
            {attachments.length ? <View style={styles.attachmentGrid}>
              {attachments.map((image) => <View key={image.id} style={[styles.attachment, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
                <Image accessibilityLabel="反馈图片预览" source={{ uri: image.uri }} resizeMode="cover" style={styles.attachmentImage} />
                <Text numberOfLines={2} style={{ color: image.state === 'failed' ? theme.colors.danger : theme.colors.textMuted, fontSize: 11 }}>
                  {image.state === 'uploading' ? '正在上传…' : image.state === 'ready' ? '已添加' : image.error || '上传失败'}
                </Text>
                <View style={styles.attachmentActions}>
                  {image.state === 'failed' ? <Pressable accessibilityRole="button" onPress={() => void uploadImage(image)}><Text style={{ color: theme.colors.accent, fontSize: 12 }}>重试</Text></Pressable> : null}
                  <Pressable accessibilityRole="button" accessibilityLabel="移除反馈图片" onPress={() => setAttachments((current) => current.filter((item) => item.id !== image.id))}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>移除</Text></Pressable>
                </View>
              </View>)}
            </View> : null}
          </View>
          <Text style={[styles.environmentHint, { color: theme.colors.textMuted }]}>提交时会附带 App 版本、Android 版本和设备型号，不会收集设备唯一标识。</Text>
          {submitDisabledReason ? <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: theme.colors.textMuted }]}>{submitDisabledReason}</Text> : null}
          {message ? <Text accessibilityRole={success ? 'summary' : undefined} style={[styles.message, { color: success ? theme.colors.success : theme.colors.danger }]}>{message}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: submitting || attachmentsBusy || attachmentsFailed || authStatus !== 'authenticated' || !canSubmitFeedback }} disabled={submitting || attachmentsBusy || attachmentsFailed || authStatus !== 'authenticated' || !canSubmitFeedback} onPress={() => void submit()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: submitting || attachmentsBusy || attachmentsFailed || authStatus !== 'authenticated' || !canSubmitFeedback ? 0.55 : 1 }]}>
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
  counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -6 },
  lengthHint: { flex: 1, fontSize: 11, lineHeight: 16 },
  environmentHint: { fontSize: 11, lineHeight: 17 },
  attachmentsSection: { gap: 8 },
  attachmentsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  chooseImagesButton: { minHeight: 38, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  attachmentGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  attachment: { width: 92, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 5, gap: 5 },
  attachmentImage: { width: 80, height: 72, borderRadius: 5 },
  attachmentActions: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 24, alignItems: 'center' },
  message: { fontSize: 13, lineHeight: 18 },
  primaryButton: { minHeight: 46, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  primaryLabel: { color: '#fff', fontSize: 15, fontWeight: '700' },
  secondaryButton: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  secondaryLabel: { fontSize: 14, fontWeight: '700' },
})
