import * as ImagePicker from 'expo-image-picker'
import { File } from 'expo-file-system'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { phase4Api } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { TextCardEditor } from '@/src/components/TextCardEditor'
import { resolveImageFilename, resolveImageMimeType } from '@/src/lib/image-upload'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { DEFAULT_TEXT_CARD_TEMPLATE_ID } from '@/src/lib/text-card-templates'
import type { CloudDraft, Phase4Board } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

const MAX_IMAGES = 9
const MAX_FILE_SIZE = 20 * 1024 * 1024

type Attachment = {
  id: string
  uri: string
  name: string
  type: string
  size?: number
  remoteUrl?: string
  state: 'ready' | 'uploading' | 'uploaded' | 'failed'
  error?: string
}

function draftAttachments(draft: CloudDraft | null): Attachment[] {
  return (draft?.imageUrls || []).map((url, index) => ({
    id: `remote-${index}-${url}`,
    uri: url,
    name: `image-${index + 1}.webp`,
    type: 'image/webp',
    remoteUrl: url,
    state: 'uploaded',
  }))
}

export default function CreatePostScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, user } = useAuth()
  const [boards, setBoards] = useState<Phase4Board[]>([])
  const [boardId, setBoardId] = useState('')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [textCardText, setTextCardText] = useState('')
  const [textCardTextEdited, setTextCardTextEdited] = useState(false)
  const [textCardTemplateId, setTextCardTemplateId] = useState(DEFAULT_TEXT_CARD_TEMPLATE_ID)
  const [textCardEditorOpen, setTextCardEditorOpen] = useState(false)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [draftVersion, setDraftVersion] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const hydrated = useRef(false)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveRef = useRef<() => Promise<void>>(async () => undefined)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const [boardResponse, draftResponse] = await Promise.all([phase4Api.boards(), phase4Api.draft()])
      const availableBoards = boardResponse.boards.filter((item) => item.isActive !== false && !item.isAnnouncement)
      setBoards(availableBoards)
      const draft = draftResponse.draft
      setBoardId(draft?.boardId || availableBoards[0]?.id || '')
      setTitle(draft?.title || '')
      setContent(draft?.content || '')
      setAttachments(draftAttachments(draft))
      setDraftVersion(draft?.version ?? null)
      hydrated.current = true
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : '发帖编辑器暂时无法加载')
    } finally {
      setLoading(false)
    }
  }, [])

  const saveDraft = useCallback(async () => {
    if (!hydrated.current || !boardId) return
    setSaving(true)
    setNotice(null)
    try {
      const response = await phase4Api.saveDraft({
        expectedVersion: draftVersion,
        boardId,
        title,
        content,
        imageUrls: attachments.flatMap((item) => item.remoteUrl ? [item.remoteUrl] : []),
      })
      setDraftVersion(response.draft.version)
      setNotice('草稿已同步')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setNotice('草稿已在其他设备更新，请重新打开草稿')
      else setNotice(error instanceof ApiError ? error.message : '草稿同步失败，稍后可重试')
    } finally {
      setSaving(false)
    }
  }, [attachments, boardId, content, draftVersion, title])

  useEffect(() => {
    saveRef.current = saveDraft
  }, [saveDraft])

  useEffect(() => {
    if (status === 'authenticated') void load()
  }, [load, status])

  useEffect(() => {
    if (!textCardTextEdited) setTextCardText(title)
  }, [textCardTextEdited, title])

  useEffect(() => {
    if (!hydrated.current || !boardId) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => { void saveRef.current() }, 1000)
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current) }
  }, [attachments, boardId, content, title])

  const pickImages = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      Alert.alert('需要照片权限', '允许访问照片后，才能把图片附加到帖子。')
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, MAX_IMAGES - attachments.length),
      quality: 0.82,
    })
    if (result.canceled) return
    const next = result.assets.slice(0, MAX_IMAGES - attachments.length).map((asset, index) => {
      const type = resolveImageMimeType(asset.mimeType, asset.uri)
      return {
        id: `${Date.now()}-${index}-${asset.uri}`,
        uri: asset.uri,
        name: resolveImageFilename(asset.fileName, asset.uri, type),
        type,
        size: asset.fileSize,
        state: asset.fileSize && asset.fileSize > MAX_FILE_SIZE ? 'failed' as const : 'ready' as const,
        error: asset.fileSize && asset.fileSize > MAX_FILE_SIZE ? '图片超过 20MB' : undefined,
      }
    })
    setAttachments((current) => [...current, ...next])
  }

  const removeImage = (id: string) => setAttachments((current) => current.filter((item) => item.id !== id))

  const uploadOne = async (item: Attachment) => {
    if (item.remoteUrl) return item.remoteUrl
    if (item.size && item.size > MAX_FILE_SIZE) throw new ApiError(413, 'CONTENT_IMAGE_TOO_LARGE', '图片超过 20MB，请选择较小的图片')
    setAttachments((current) => current.map((row) => row.id === item.id ? { ...row, state: 'uploading', error: undefined } : row))
    const file = new File(item.uri)
    const filename = resolveImageFilename(item.name, item.uri, item.type)
    const form = new FormData()
    form.append('file', file, filename)
    try {
      const response = await phase4Api.uploadContentImage(form)
      setAttachments((current) => current.map((row) => row.id === item.id ? { ...row, state: 'uploaded', remoteUrl: response.url, uri: response.url } : row))
      return response.url
    } catch (error) {
      const message = error instanceof ApiError ? error.message : '图片上传失败，可点击重试'
      setAttachments((current) => current.map((row) => row.id === item.id ? { ...row, state: 'failed', error: message } : row))
      throw error
    }
  }

  const addAndUploadTextCard = async (uri: string, filename: string) => {
    const existingTextCard = attachments.find((item) => item.name.startsWith('ecfc-text-card-v1-'))
    const nonTextCardCount = attachments.filter((item) => !item.name.startsWith('ecfc-text-card-v1-')).length
    if (!existingTextCard && nonTextCardCount >= MAX_IMAGES) throw new ApiError(400, 'TOO_MANY_IMAGES', '图片数量已达上限，请先移除一张图片')
    const attachment: Attachment = {
      id: `text-card-${Date.now()}`,
      uri,
      name: filename,
      type: 'image/png',
      state: 'ready',
    }
    setAttachments((current) => [...current.filter((item) => !item.name.startsWith('ecfc-text-card-v1-')), attachment])
    setErrorMessage(null)
    await uploadOne(attachment)
    setNotice('文字卡片已生成并上传')
  }

  const retryTextCardUpload = async () => {
    const attachment = attachments.find((item) => item.name.startsWith('ecfc-text-card-v1-'))
    if (!attachment) return false
    try {
      await uploadOne(attachment)
      setNotice('文字卡片已上传')
      return true
    } catch {
      return false
    }
  }

  const publish = async () => {
    if (publishing) return
    const cleanTitle = title.trim()
    const cleanContent = content.trim()
    if (!boardId) return setErrorMessage('请选择可发布分区')
    if (cleanTitle.length < 3) return setErrorMessage('标题不能少于 3 个字')
    if (cleanContent.length < 5) return setErrorMessage('正文不能少于 5 个字')
    setErrorMessage(null)
    setPublishing(true)
    try {
      const urls: string[] = []
      for (const item of attachments) urls.push(await uploadOne(item))
      const response = await phase4Api.createPost({ boardId, title: cleanTitle, content: cleanContent, imageUrls: urls })
      await phase4Api.deleteDraft().catch(() => undefined)
      router.replace(postDetailRoute(response.post.id, user?.uid))
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : '发布失败，当前内容已保留')
    } finally {
      setPublishing(false)
    }
  }

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后才能发帖。" /></Screen>
  if (loading) return <Screen><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在加载发帖编辑器…</Text></View></Screen>
  if (errorMessage && !boards.length) return <Screen><ErrorView message={errorMessage} onRetry={() => void load()} /></Screen>
  if (!boards.length) return <Screen><EmptyView message="暂无可发布分区" /></Screen>

  if (textCardEditorOpen) return <TextCardEditor
    text={textCardText}
    templateId={textCardTemplateId}
    onTextChange={(value) => { setTextCardText(value); setTextCardTextEdited(true) }}
    onTemplateChange={setTextCardTemplateId}
    onBack={() => setTextCardEditorOpen(false)}
    onGenerated={addAndUploadTextCard}
    onRetryUpload={retryTextCardUpload}
  />

  return (
    <Screen edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        <Text style={[styles.topTitle, { color: theme.colors.text }]}>发帖</Text>
        <Pressable onPress={() => router.push('/drafts')}><Text style={[styles.action, { color: theme.colors.accent }]}>草稿</Text></Pressable>
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>分区</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {boards.map((board) => <Pressable key={board.id} onPress={() => setBoardId(board.id)} style={[styles.chip, { borderColor: board.id === boardId ? theme.colors.accent : theme.colors.border, backgroundColor: board.id === boardId ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: board.id === boardId ? theme.colors.accent : theme.colors.textMuted }}>{board.name}</Text></Pressable>)}
          </ScrollView>
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>标题</Text>
          <TextInput maxLength={120} onChangeText={setTitle} placeholder="请输入标题" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} value={title} />
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>正文</Text>
          <TextInput multiline maxLength={20000} onChangeText={setContent} placeholder="写下你想分享的内容" placeholderTextColor={theme.colors.textMuted} style={[styles.editor, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} textAlignVertical="top" value={content} />
          <View style={styles.sectionHeader}>
            <Text style={[styles.label, { color: theme.colors.textMuted }]}>图片 {attachments.length}/{MAX_IMAGES}</Text>
            <View style={styles.attachmentActions}>
              <Pressable disabled={attachments.length >= MAX_IMAGES} onPress={() => void pickImages()}><Text style={{ color: attachments.length >= MAX_IMAGES ? theme.colors.textMuted : theme.colors.accent }}>从相册选择</Text></Pressable>
              <Pressable disabled={attachments.length >= MAX_IMAGES && !attachments.some((item) => item.name.startsWith('ecfc-text-card-v1-'))} onPress={() => { if (!textCardText.trim()) setTextCardText(title); setTextCardEditorOpen(true) }}><Text style={{ color: attachments.length >= MAX_IMAGES && !attachments.some((item) => item.name.startsWith('ecfc-text-card-v1-')) ? theme.colors.textMuted : theme.colors.accent }}>{attachments.some((item) => item.name.startsWith('ecfc-text-card-v1-')) ? '编辑文字卡片' : '文字卡片'}</Text></Pressable>
            </View>
          </View>
          <View style={styles.imageGrid}>
            {attachments.map((item) => <View key={item.id} style={styles.imageCell}>
              <Image source={{ uri: resolveMediaUrl(item.uri) || item.uri }} style={styles.preview} />
              <Pressable onPress={() => removeImage(item.id)} style={[styles.remove, { backgroundColor: theme.colors.danger }]}><Text style={styles.removeText}>×</Text></Pressable>
              {item.state === 'uploading' ? <View style={styles.imageOverlay}><ActivityIndicator color="#fff" /></View> : null}
              {item.state === 'failed' ? <Pressable onPress={() => void uploadOne(item).catch(() => undefined)} style={[styles.retry, { backgroundColor: theme.colors.surface }]}><Text style={{ color: theme.colors.danger, fontSize: 12 }}>重试</Text></Pressable> : null}
            </View>)}
          </View>
          {notice ? <Text style={[styles.notice, { color: theme.colors.textMuted }]}>{notice}{saving ? '…' : ''}</Text> : null}
          {errorMessage ? <Text style={[styles.error, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
          <View style={styles.buttons}>
            <Pressable disabled={saving || publishing} onPress={() => void saveDraft()} style={[styles.secondaryButton, { borderColor: theme.colors.accent, opacity: saving ? 0.5 : 1 }]}><Text style={{ color: theme.colors.accent }}>{saving ? '保存中…' : '手动保存草稿'}</Text></Pressable>
            <Pressable disabled={publishing} onPress={() => void publish()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: publishing ? 0.6 : 1 }]}>{publishing ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>发布</Text>}</Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  action: { fontSize: 14, fontWeight: '600' },
  content: { padding: 16, paddingBottom: 40 },
  label: { marginTop: 12, marginBottom: 8, fontSize: 13, fontWeight: '600' },
  chips: { gap: 8, paddingBottom: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 2 },
  input: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderRadius: 2, fontSize: 16 },
  editor: { minHeight: 180, padding: 12, borderWidth: 1, borderRadius: 2, fontSize: 15, lineHeight: 23 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  attachmentActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  imageCell: { width: '31%', aspectRatio: 1, position: 'relative' },
  preview: { width: '100%', height: '100%', backgroundColor: '#777' },
  remove: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: '#fff', fontSize: 18, lineHeight: 20 },
  imageOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.45)' },
  retry: { position: 'absolute', bottom: 4, left: 4, paddingHorizontal: 8, paddingVertical: 5 },
  notice: { marginTop: 12, fontSize: 13 },
  error: { marginTop: 12, fontSize: 14, lineHeight: 20 },
  buttons: { gap: 10, marginTop: 20 },
  secondaryButton: { alignItems: 'center', paddingVertical: 12, borderWidth: 1, borderRadius: 2 },
  primaryButton: { alignItems: 'center', minHeight: 46, justifyContent: 'center', borderRadius: 2 },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
})
