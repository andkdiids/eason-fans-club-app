import * as ImagePicker from 'expo-image-picker'
import { File } from 'expo-file-system'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { forumApi } from '@/src/api/forum'
import { phase4Api } from '@/src/api/phase4'
import { postsApi } from '@/src/api/posts'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { TextCardEditor } from '@/src/components/TextCardEditor'
import { PostRichTextEditor } from '@/src/components/PostRichTextEditor'
import { resolveImageFilename, resolveImageMimeType } from '@/src/lib/image-upload'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { getInitialNewPostBoardId, getNewPostBoards } from '@/src/lib/post-board-access'
import { shouldPersistPostDraft } from '@/src/lib/post-draft'
import { publishPostMutation } from '@/src/lib/post-mutation-events'
import { DEFAULT_TEXT_CARD_TEMPLATE_ID } from '@/src/lib/text-card-templates'
import { emptyRichContent, isRichTextContent, plainTextToRichContent, removeRichTextImage, richContentToPlainText } from '@/src/lib/rich-content-editor'
import type { RichTextContent } from '@/src/types/post'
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
  remoteMediaId?: string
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
  const params = useLocalSearchParams<{ editPostId?: string | string[] }>()
  const editPostId = typeof params.editPostId === 'string' ? params.editPostId : Array.isArray(params.editPostId) ? params.editPostId[0] : undefined
  const { status, user, sessionGeneration } = useAuth()
  const sessionGenerationRef = useRef(sessionGeneration)
  useLayoutEffect(() => { sessionGenerationRef.current = sessionGeneration }, [sessionGeneration])
  const loadSequence = useRef(0)
  const [boards, setBoards] = useState<Phase4Board[]>([])
  const availableBoardsRef = useRef<Phase4Board[]>([])
  const [boardId, setBoardId] = useState('')
  const [title, setTitle] = useState('')
  const [richContent, setRichContent] = useState<RichTextContent>(emptyRichContent)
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
  const [announcementPermissionError, setAnnouncementPermissionError] = useState<string | null>(null)
  const [checkingAnnouncementPermission, setCheckingAnnouncementPermission] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const hydrated = useRef(false)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveRef = useRef<() => Promise<void>>(async () => undefined)
  const editBaseline = useRef<string | null>(null)

  const currentEditSnapshot = () => JSON.stringify({
    boardId,
    title,
    richContent,
    attachments: attachments.map(({ remoteMediaId, remoteUrl, name }) => ({ remoteMediaId, remoteUrl, name })),
  })

  const requestBack = () => {
    if (!editPostId || editBaseline.current === currentEditSnapshot() || publishing) {
      router.back()
      return
    }
    Alert.alert('放弃本次编辑？', '尚未保存的修改将不会提交。', [
      { text: '继续编辑', style: 'cancel' },
      { text: '放弃并返回', style: 'destructive', onPress: () => router.back() },
    ])
  }

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current
    const requestedGeneration = sessionGeneration
    const isCurrent = () => requestId === loadSequence.current && requestedGeneration === sessionGenerationRef.current
    setLoading(true)
    setErrorMessage(null)
    setAnnouncementPermissionError(null)
    try {
      if (editPostId) {
        const [boardResponse, { post }] = await Promise.all([phase4Api.boards(), postsApi.editable(editPostId)])
        if (!isCurrent()) return
        availableBoardsRef.current = boardResponse.boards
        let canCreateAnnouncement = false
        try {
          const permissionResponse = await forumApi.discover({ mode: 'latest', limit: 1 })
          if (!isCurrent()) return
          canCreateAnnouncement = permissionResponse.permissions?.canCreateAnnouncement === true
        } catch (cause) {
          if (__DEV__) console.warn('[CreatePost] Unable to confirm announcement publishing capability', cause)
          if (isCurrent()) setAnnouncementPermissionError('暂时无法确认公告区发布权限，普通分区仍可使用。请稍后重试。')
        }
        if (!isCurrent()) return
        const availableBoards = getNewPostBoards(boardResponse.boards, canCreateAnnouncement)
        setBoards(availableBoards)
        if (!post.boardId || !post.id) throw new ApiError(404, 'POST_NOT_FOUND', '帖子不存在或无权编辑')
        setBoardId(availableBoards.some((board) => board.id === post.boardId) ? post.boardId : '')
        setTitle(post.title || '')
        const nextRich = isRichTextContent(post.richContent) ? post.richContent : plainTextToRichContent(post.content || '')
        setRichContent(nextRich)
        const nextAttachments = post.media.map((media, index) => ({
          id: `existing-${media.id}`,
          uri: media.url,
          name: `image-${(media.sortOrder ?? index) + 1}.webp`,
          type: 'image/webp',
          remoteUrl: media.url,
          remoteMediaId: media.id,
          state: 'uploaded' as const,
          error: media.broken ? '原图链接可能已失效' : undefined,
        }))
        setAttachments(nextAttachments)
        setDraftVersion(null)
        editBaseline.current = JSON.stringify({
          boardId: post.boardId,
          title: post.title || '',
          richContent: nextRich,
          attachments: nextAttachments.map(({ remoteMediaId, remoteUrl, name }) => ({ remoteMediaId, remoteUrl, name })),
        })
      } else {
        const [boardResponse, draftResponse] = await Promise.all([phase4Api.boards(), phase4Api.draft()])
        if (!isCurrent()) return
        availableBoardsRef.current = boardResponse.boards
        let canCreateAnnouncement = false
        try {
          const permissionResponse = await forumApi.discover({ mode: 'latest', limit: 1 })
          if (!isCurrent()) return
          canCreateAnnouncement = permissionResponse.permissions?.canCreateAnnouncement === true
        } catch (cause) {
          if (__DEV__) console.warn('[CreatePost] Unable to confirm announcement publishing capability', cause)
          setAnnouncementPermissionError('暂时无法确认公告区发布权限，普通分区仍可使用。请稍后重试。')
        }
        const availableBoards = getNewPostBoards(boardResponse.boards, canCreateAnnouncement)
        if (!isCurrent()) return
        setBoards(availableBoards)
        const draft = draftResponse.draft
        setBoardId(getInitialNewPostBoardId(draft?.boardId, availableBoards))
        setTitle(draft?.title || '')
        setRichContent(isRichTextContent(draft?.richContent) ? draft.richContent : plainTextToRichContent(draft?.content || ''))
        setAttachments(draftAttachments(draft))
        setDraftVersion(draft?.version ?? null)
      }
      hydrated.current = true
    } catch (error) {
      if (isCurrent()) setErrorMessage(getUserFacingErrorMessage(error, '发帖编辑器暂时无法加载'))
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }, [editPostId, sessionGeneration])

  const retryAnnouncementPermission = useCallback(async () => {
    if (!availableBoardsRef.current.length || checkingAnnouncementPermission) return
    const requestId = ++loadSequence.current
    const requestedGeneration = sessionGeneration
    setCheckingAnnouncementPermission(true)
    try {
      const permissionResponse = await forumApi.discover({ mode: 'latest', limit: 1 })
      if (requestId !== loadSequence.current || requestedGeneration !== sessionGenerationRef.current) return
      const availableBoards = getNewPostBoards(availableBoardsRef.current, permissionResponse.permissions?.canCreateAnnouncement === true)
      setBoards(availableBoards)
      setBoardId((current) => getInitialNewPostBoardId(current, availableBoards))
      setAnnouncementPermissionError(null)
    } catch (cause) {
      if (__DEV__) console.warn('[CreatePost] Unable to confirm announcement publishing capability', cause)
      if (requestId === loadSequence.current && requestedGeneration === sessionGenerationRef.current) setAnnouncementPermissionError('暂时无法确认公告区发布权限，请检查网络后重试。')
    } finally {
      if (requestId === loadSequence.current && requestedGeneration === sessionGenerationRef.current) setCheckingAnnouncementPermission(false)
    }
  }, [checkingAnnouncementPermission, sessionGeneration])

  const saveDraft = useCallback(async () => {
    if (!hydrated.current || !boardId || editPostId) return
    const content = richContentToPlainText(richContent)
    const imageUrls = attachments.flatMap((item) => item.remoteUrl ? [item.remoteUrl] : [])
    if (!shouldPersistPostDraft({ title, content, imageUrls })) return
    setSaving(true)
    setNotice(null)
    try {
      const response = await phase4Api.saveDraft({
        expectedVersion: draftVersion,
        boardId,
        title,
        content,
        richContent,
        imageUrls,
      })
      setDraftVersion(response.draft.version)
      setNotice('草稿已同步')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setNotice('草稿已在其他设备更新，请重新打开草稿')
      else setNotice(getUserFacingErrorMessage(error, '草稿同步失败，稍后可重试'))
    } finally {
      setSaving(false)
    }
  }, [attachments, boardId, draftVersion, editPostId, richContent, title])

  useEffect(() => {
    saveRef.current = saveDraft
  }, [saveDraft])

  useEffect(() => {
    if (status === 'authenticated') void load()
  }, [load, sessionGeneration, status])

  useEffect(() => {
    if (!textCardTextEdited) setTextCardText(title)
  }, [textCardTextEdited, title])

  useEffect(() => {
    if (!hydrated.current || !boardId || editPostId) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    const content = richContentToPlainText(richContent)
    const imageUrls = attachments.flatMap((item) => item.remoteUrl ? [item.remoteUrl] : [])
    if (!shouldPersistPostDraft({ title, content, imageUrls })) return
    saveTimer.current = setTimeout(() => { void saveRef.current() }, 1000)
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current) }
  }, [attachments, boardId, editPostId, richContent, title])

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

  const removeImage = (id: string) => {
    const target = attachments.find((item) => item.id === id)
    if (target?.remoteUrl) setRichContent((current) => removeRichTextImage(current, target.remoteUrl!))
    setAttachments((current) => current.filter((item) => item.id !== id))
  }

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
      const message = getUserFacingErrorMessage(error, '图片上传失败，可点击重试')
      setAttachments((current) => current.map((row) => row.id === item.id ? { ...row, state: 'failed', error: message } : row))
      throw error
    }
  }

  const pickRichImage = async () => {
    if (attachments.length >= MAX_IMAGES) {
      setErrorMessage(`最多添加 ${MAX_IMAGES} 张图片`)
      return null
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      Alert.alert('需要照片权限', '允许访问照片后，才能插入图片。')
      return null
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, quality: 0.82 })
    if (result.canceled || !result.assets?.length) return null
    const asset = result.assets[0]
    if (asset.fileSize && asset.fileSize > MAX_FILE_SIZE) {
      setErrorMessage('图片超过 20MB，请选择较小的图片')
      return null
    }
    const type = resolveImageMimeType(asset.mimeType, asset.uri)
    const name = resolveImageFilename(asset.fileName, asset.uri, type)
    const attachment: Attachment = { id: `rich-image-${Date.now()}`, uri: asset.uri, name, type, size: asset.fileSize, state: 'uploading' }
    setAttachments((current) => [...current, attachment])
    try {
      const form = new FormData()
      form.append('file', new File(asset.uri), name)
      const response = await phase4Api.uploadContentImage(form)
      setAttachments((current) => current.map((item) => item.id === attachment.id ? { ...item, uri: response.url, remoteUrl: response.url, state: 'uploaded' } : item))
      setErrorMessage(null)
      return response.url
    } catch (error) {
      const message = getUserFacingErrorMessage(error, '图片上传失败，请稍后重试')
      setAttachments((current) => current.map((item) => item.id === attachment.id ? { ...item, state: 'failed', error: message } : item))
      setErrorMessage(message)
      return null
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
    const cleanContent = richContentToPlainText(richContent)
    if (!boardId) return setErrorMessage('请选择可发布分区')
    if (cleanTitle.length < 3) return setErrorMessage('标题不能少于 3 个字')
    if (cleanContent.length < 5) return setErrorMessage('正文不能少于 5 个字')
    setErrorMessage(null)
    setPublishing(true)
    try {
      if (editPostId) {
        const keepMediaIds = attachments.flatMap((item) => item.remoteMediaId ? [item.remoteMediaId] : [])
        const addImageUrls: string[] = []
        for (const item of attachments) {
          if (item.remoteMediaId) continue
          addImageUrls.push(await uploadOne(item))
        }
        await postsApi.update(editPostId, { boardId, title: cleanTitle, content: cleanContent, richContent, keepMediaIds, addImageUrls })
        publishPostMutation({ type: 'updated', postId: editPostId, patch: { title: cleanTitle, content: cleanContent, contentPreview: cleanContent } })
        editBaseline.current = currentEditSnapshot()
        setNotice('帖子已更新')
        router.back()
        return
      }
      const urls: string[] = []
      for (const item of attachments) urls.push(await uploadOne(item))
      const response = await phase4Api.createPost({ boardId, title: cleanTitle, content: cleanContent, richContent, imageUrls: urls })
      await phase4Api.deleteDraft().catch(() => undefined)
      router.replace(postDetailRoute(response.post.id, user?.uid))
    } catch (error) {
      setErrorMessage(getUserFacingErrorMessage(error, '发布失败，当前内容已保留'))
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

  const hasDraftContent = shouldPersistPostDraft({
    title,
    content: richContentToPlainText(richContent),
    imageUrls: attachments.flatMap((item) => item.remoteUrl ? [item.remoteUrl] : []),
  })

  return (
    <Screen edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={requestBack}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        <Text style={[styles.topTitle, { color: theme.colors.text }]}>{editPostId ? '编辑帖子' : '发帖'}</Text>
        {editPostId ? <View style={styles.topActionSpacer} /> : <Pressable onPress={() => router.push('/drafts')}><Text style={[styles.action, { color: theme.colors.accent }]}>草稿</Text></Pressable>}
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>分区</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {boards.map((board) => <Pressable key={board.id} onPress={() => setBoardId(board.id)} style={[styles.chip, { borderColor: board.id === boardId ? theme.colors.accent : theme.colors.border, backgroundColor: board.id === boardId ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: board.id === boardId ? theme.colors.accent : theme.colors.textMuted }}>{board.name}</Text></Pressable>)}
          </ScrollView>
          {announcementPermissionError ? <View style={styles.permissionNotice}>
            <Text style={[styles.notice, { color: theme.colors.textMuted }]}>{announcementPermissionError}</Text>
            <Pressable accessibilityRole="button" disabled={checkingAnnouncementPermission} onPress={() => void retryAnnouncementPermission()}>
              <Text style={{ color: theme.colors.accent }}>{checkingAnnouncementPermission ? '正在重试…' : '重试'}</Text>
            </Pressable>
          </View> : null}
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>标题</Text>
          <TextInput maxLength={120} onChangeText={setTitle} placeholder="请输入标题" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} value={title} />
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>正文</Text>
          <PostRichTextEditor value={richContent} onChange={setRichContent} onPickImage={pickRichImage} disabled={publishing} />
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
            {editPostId ? null : <Pressable disabled={saving || publishing || !hasDraftContent} onPress={() => void saveDraft()} style={[styles.secondaryButton, { borderColor: theme.colors.accent, opacity: saving || !hasDraftContent ? 0.5 : 1 }]}><Text style={{ color: theme.colors.accent }}>{saving ? '保存中…' : '手动保存草稿'}</Text></Pressable>}
            <Pressable disabled={publishing} onPress={() => void publish()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: publishing ? 0.6 : 1 }]}>{publishing ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{editPostId ? '保存修改' : '发布'}</Text>}</Pressable>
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
  topActionSpacer: { width: 36 },
  content: { padding: 16, paddingBottom: 40 },
  label: { marginTop: 12, marginBottom: 8, fontSize: 13, fontWeight: '600' },
  chips: { gap: 8, paddingBottom: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 2 },
  input: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderRadius: 2, fontSize: 16 },
  editor: { minHeight: 180, padding: 12, borderWidth: 1, borderRadius: 2, fontSize: 15, lineHeight: 23 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  attachmentActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  permissionNotice: { marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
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
