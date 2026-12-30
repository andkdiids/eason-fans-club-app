import * as ImagePicker from 'expo-image-picker'
import { File } from 'expo-file-system'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, AppState, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { randomUUID } from 'expo-crypto'
import { livePhotoApi, withNativeLivePhotoDeadline } from '@/src/api/live-photo'
import { adminCenterApi } from '@/src/api/admin-center'
import { forumApi } from '@/src/api/forum'
import { phase4Api } from '@/src/api/phase4'
import { adoptOwnerLegacyDraft, listOwnerDrafts, publishOwnerDraft, saveLegacyDraft, saveOwnerDraft, type DraftPayload, type DraftCreatePayload } from '@/src/api/post-draft-lifecycle'
import { postsApi } from '@/src/api/posts'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { TextCardEditor } from '@/src/components/TextCardEditor'
import { PostRichTextEditor } from '@/src/components/PostRichTextEditor'
import { resolveImageFilename, resolveImageMimeType } from '@/src/lib/image-upload'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { livePhotoId, livePhotoMarker, livePhotoUrl } from '@/src/lib/live-media'
import { classifyPostSelection, LIVE_PHOTO_STATIC_NOTICE } from '@/src/lib/live-photo-selection'
import { prepareLivePhotoCover } from '@/src/lib/live-photo-cover'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { getInitialNewPostBoardId, getNewPostBoards } from '@/src/lib/post-board-access'
import { shouldPersistPostDraft } from '@/src/lib/post-draft'
import { compatibleNativeDraft, draftIdPattern, DraftSaveReplay, record } from '@/src/lib/post-draft-lifecycle'
import { defaultPostScheduleLocal, getPostScheduleDateChoices, postPublishModePayload, postScheduleErrorMessage, updatePostScheduleDate, updatePostScheduleTime, validatePostSchedule, type PostExpiryType, type PostPublishMode } from '@/src/lib/post-scheduling'
import { publishPostMutation } from '@/src/lib/post-mutation-events'
import { DEFAULT_TEXT_CARD_TEMPLATE_ID } from '@/src/lib/text-card-templates'
import { emptyRichContent, isRichTextContent, plainTextToRichContent, removeRichTextImage, richContentToPlainText } from '@/src/lib/rich-content-editor'
import type { RichTextContent } from '@/src/types/post'
import type { CloudDraft, Phase4Board } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

const MAX_IMAGES = 9
const MAX_FILE_SIZE = 20 * 1024 * 1024
const ANNOUNCEMENT_PERMISSION_QUERY = { mode: 'latest', limit: 8, includeTopics: false } as const
const EXPIRY_CHOICES = [[null, '不限时'], ['TODAY', '限时今日'], ['HOURS_24', '24 小时'], ['DAYS_3', '3 天'], ['DAYS_7', '7 天']] as const

type Attachment = {
  id: string
  uri: string
  name: string
  type: string
  size?: number
  width?: number
  height?: number
  remoteUrl?: string
  remoteMediaId?: string
  staticLiveFallback?: boolean
  fallbackTemporaryUri?: string
  state: 'ready' | 'uploading' | 'uploaded' | 'failed'
  error?: string
  live?: { requestId: string; videoUri?: string; videoName?: string; assetId?: string; extracted?: { coverUri: string; videoUri: string }; appleIdentifier?: string; normalizedCoverUri?: string; normalizedTemporaryUris?: string[] }
}

function removeTemporaryFiles(uris?: readonly string[]) {
  for (const uri of uris || []) {
    try {
      const file = new File(uri)
      if (file.exists) file.delete()
    } catch {
      // Cache cleanup is best effort and must not change the upload result.
    }
  }
}

function removeExtractedFiles(extracted?: { coverUri: string; videoUri: string }) {
  removeTemporaryFiles(extracted ? Object.values(extracted) : undefined)
}

function draftAttachments(draft: CloudDraft | null): Attachment[] {
  return (draft?.imageUrls || []).map((url, index) => ({
    id: `remote-${index}-${url}`,
    uri: livePhotoId(url) ? livePhotoUrl(livePhotoId(url)!, 'cover')! : url,
    name: `image-${index + 1}.webp`,
    type: 'image/webp',
    remoteUrl: url,
    ...(livePhotoId(url) ? { live: { requestId: '', assetId: livePhotoId(url)! } } : {}),
    state: 'uploaded',
  }))
}

function makeDraftPayload(boardId: string, title: string, richContent: RichTextContent, imageUrls: string[],
  mode: PostPublishMode, scheduledLocal: string, expiryType: PostExpiryType | null): DraftPayload {
  return { boardId, title, content: richContentToPlainText(richContent), richContent, imageUrls, expiryType,
    publishSettings: { visibility: 'PUBLIC', mode, scheduledLocal: mode === 'SCHEDULED' ? scheduledLocal : '' } }
}

const draftPayloadKey = (value: DraftPayload) => JSON.stringify(value)
type SubmitAttempt = { createKey: string; draft: CloudDraft; protocol: 'v2' | 'legacy'; payload: DraftCreatePayload }

export default function CreatePostScreen() {
  const { user, sessionGeneration, status } = useAuth()
  const params = useLocalSearchParams<{ lifecycleDraftId?: string; legacyDraftId?: string; editPostId?: string; newDraft?: string }>()
  if (status !== 'authenticated' || !user) return <Screen><ErrorView title="需要登录" message="登录后才能发帖。" /></Screen>
  const key = [user.id, sessionGeneration, params.lifecycleDraftId, params.legacyDraftId, params.editPostId, params.newDraft].join(':')
  return <CreatePostOwner key={key} />
}

function CreatePostOwner() {
  const theme = useAppTheme()
  const router = useRouter()
  const params = useLocalSearchParams<{ editPostId?: string | string[]; lifecycleDraftId?: string; legacyDraftId?: string; adoptLegacy?: string; newDraft?: string }>()
  const lifecycleDraftId = typeof params.lifecycleDraftId === 'string' ? params.lifecycleDraftId : undefined
  const legacyDraftId = typeof params.legacyDraftId === 'string' ? params.legacyDraftId : undefined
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
  const [publishMode, setPublishMode] = useState<PostPublishMode>('IMMEDIATE')
  const [scheduledLocal, setScheduledLocal] = useState('')
  const [scheduleTimePickerVisible, setScheduleTimePickerVisible] = useState(false)
  const [scheduleTimeDraft, setScheduleTimeDraft] = useState('18:00')
  const [expiryType, setExpiryType] = useState<PostExpiryType | null>(null)
  const [publishSettingsOpen, setPublishSettingsOpen] = useState(false)
  const [canScheduleNextDay, setCanScheduleNextDay] = useState(false)
  const [draftBlocked, setDraftBlocked] = useState(false)
  const [submitPending, setSubmitPending] = useState(false)
  const draftProtocol = useRef<'v2' | 'legacy' | null>(null)
  const draftAcknowledged = useRef<CloudDraft | null>(null)
  const lifecycleEditId = useRef<string | null>(null)
  const draftKey = useRef('')
  const [saveReplay] = useState(() => new DraftSaveReplay<DraftPayload>())
  const draftBusy = useRef(false)
  const blockedRef = useRef(false)
  const rechecking = useRef(false)
  const submitAttempt = useRef<SubmitAttempt | null>(null)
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
  const uploadForDraftRef = useRef<(item: Attachment) => Promise<string>>(async () => '')
  const activeAttachmentUploads = useRef(new Map<string, Promise<string>>())
  const staticLiveNoticeShown = useRef(false)
  const editBaseline = useRef<string | null>(null)
  const removedAttachments = useRef(new Set<string>())
  const uploadingAttachments = useRef(new Set<string>())
  const mounted = useRef(true)
  const attachmentSnapshot = useRef(attachments)
  useLayoutEffect(() => { attachmentSnapshot.current = attachments }, [attachments])
  useEffect(() => {
    mounted.current = true
    const uploads = uploadingAttachments.current
    return () => {
      mounted.current = false
      for (const item of attachmentSnapshot.current) {
        if (!uploads.has(item.id)) {
          removeExtractedFiles(item.live?.extracted)
          removeTemporaryFiles(item.live?.normalizedTemporaryUris)
          removeTemporaryFiles(item.fallbackTemporaryUri ? [item.fallbackTemporaryUri] : undefined)
        }
      }
    }
  }, [sessionGeneration])

  const openScheduleTimePicker = () => {
    const current = scheduledLocal.slice(11, 16)
    setScheduleTimeDraft(/^\d{2}:\d{2}$/.test(current) ? current : '18:00')
    setScheduleTimePickerVisible(true)
  }

  const applyScheduleTime = () => {
    setScheduledLocal((current) => updatePostScheduleTime(current || defaultPostScheduleLocal(), scheduleTimeDraft))
    setScheduleTimePickerVisible(false)
  }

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
          const permissionResponse = await forumApi.discover(ANNOUNCEMENT_PERMISSION_QUERY)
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
          ...(media.videoUrl ? { live: { requestId: '', assetId: livePhotoId(media.videoUrl) || undefined } } : {}),
          state: 'uploaded' as const,
          error: media.broken ? '原图链接可能已失效' : undefined,
        }))
        setAttachments(nextAttachments)
        draftAcknowledged.current = null
        editBaseline.current = JSON.stringify({
          boardId: post.boardId,
          title: post.title || '',
          richContent: nextRich,
          attachments: nextAttachments.map(({ remoteMediaId, remoteUrl, name }) => ({ remoteMediaId, remoteUrl, name })),
        })
      } else {
        if ((lifecycleDraftId && !draftIdPattern.test(lifecycleDraftId)) || (legacyDraftId && !/^[a-z0-9_-]{1,128}$/i.test(legacyDraftId))) {
          throw new ApiError(400, 'INVALID_DRAFT_ID', '草稿链接无效，请返回草稿箱。')
        }
        const [boardResponse, draftResponse] = await Promise.all([
          phase4Api.boards(),
          listOwnerDrafts(lifecycleDraftId ? { ids: [lifecycleDraftId] } : {}),
        ])
        if (!isCurrent()) return
        availableBoardsRef.current = boardResponse.boards
        let canCreateAnnouncement = false
        try {
          const permissionResponse = await forumApi.discover(ANNOUNCEMENT_PERMISSION_QUERY)
          if (!isCurrent()) return
          canCreateAnnouncement = permissionResponse.permissions?.canCreateAnnouncement === true
        } catch (cause) {
          if (__DEV__) console.warn('[CreatePost] Unable to confirm announcement publishing capability', cause)
          setAnnouncementPermissionError('暂时无法确认公告区发布权限，普通分区仍可使用。请稍后重试。')
        }
        const availableBoards = getNewPostBoards(boardResponse.boards, canCreateAnnouncement)
        if (!isCurrent()) return
        let draft: CloudDraft | null = null
        if (draftResponse.protocol === 'v2') {
          if (!draftResponse.writesEnabled) throw new ApiError(409, 'DRAFT_PAUSED', '草稿编辑暂不可用，原内容已保留。')
          let row = draftResponse.rows.find(item => item.id === lifecycleDraftId)
          if (lifecycleDraftId && !row && draftResponse.legacy?.id === lifecycleDraftId) {
            const legacy = draftResponse.legacy
            if (params.adoptLegacy !== String(legacy.version) || !compatibleNativeDraft(legacy)) {
              throw new ApiError(409, 'DRAFT_CONFLICT', '旧草稿有更新，请返回草稿箱重新打开。')
            }
            await adoptOwnerLegacyDraft(legacy)
            if (!isCurrent()) return
            const migrated = await listOwnerDrafts({ ids: [lifecycleDraftId] })
            if (!isCurrent()) return
            if (!migrated.writesEnabled) throw new ApiError(409, 'DRAFT_PAUSED', '草稿编辑暂不可用。')
            row = migrated.rows.find(item => item.id === lifecycleDraftId)
          }
          if (lifecycleDraftId && row?.state !== 'ACTIVE') {
            throw new ApiError(409, 'DRAFT_UNAVAILABLE', row?.state === 'SUBMITTING' ? '草稿正在处理中，请稍后查看。' : '草稿已变化，请返回草稿箱刷新。')
          }
          if (legacyDraftId) throw new ApiError(409, 'DRAFT_CHANGED', '草稿已更新，请返回草稿箱刷新。')
          draft = row?.state === 'ACTIVE' ? row.draft : null
          draftProtocol.current = 'v2'
          lifecycleEditId.current = draft?.id ?? randomUUID().toLowerCase()
        } else {
          if (lifecycleDraftId || (legacyDraftId && draftResponse.legacy?.id !== legacyDraftId) || (params.newDraft === '1' && draftResponse.legacy)) {
            throw new ApiError(409, 'DRAFT_CHANGED', '请返回草稿箱打开当前草稿。')
          }
          draft = draftResponse.legacy
          draftProtocol.current = 'legacy'
          lifecycleEditId.current = null
        }
        if (draft && !compatibleNativeDraft(draft)) throw new ApiError(409, 'DRAFT_WEB_ONLY', '此草稿请在网页继续编辑，原内容和附件已保留。')
        setBoards(availableBoards)
        draftAcknowledged.current = draft
        const initialBoard = getInitialNewPostBoardId(draft?.boardId, availableBoards)
        const initialTitle = draft?.title || ''
        const initialRich = isRichTextContent(draft?.richContent) ? draft.richContent : plainTextToRichContent(draft?.content || '')
        const settings = record(draft?.publishSettings)
        const initialMode = settings?.mode === 'SCHEDULED' ? 'SCHEDULED' as const : 'IMMEDIATE' as const
        const initialTime = typeof settings?.scheduledLocal === 'string' ? settings.scheduledLocal : ''
        const expiry = draft?.expiryType
        const initialExpiry = expiry === 'TODAY' || expiry === 'HOURS_24' || expiry === 'DAYS_3' || expiry === 'DAYS_7' ? expiry : null
        draftKey.current = draftPayloadKey(makeDraftPayload(initialBoard, initialTitle, initialRich, draft?.imageUrls ?? [], initialMode, initialTime, initialExpiry))
        setBoardId(initialBoard)
        setTitle(initialTitle)
        setRichContent(initialRich)
        setAttachments(draftAttachments(draft))
        setPublishMode(initialMode)
        setScheduledLocal(initialTime)
        setExpiryType(initialExpiry)
      }
      // Restore schedule and expiry only from the exact hydrated draft.
      try {
        const modules = await adminCenterApi.capabilities()
        if (!isCurrent()) return
        setCanScheduleNextDay(modules.some((module) => module.available && module.scopes.includes('post_manage')))
      } catch {
        if (isCurrent()) setCanScheduleNextDay(false)
      }
      hydrated.current = true
    } catch (error) {
      if (isCurrent()) setErrorMessage(getUserFacingErrorMessage(error, '发帖编辑器暂时无法加载'))
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }, [editPostId, legacyDraftId, lifecycleDraftId, params.adoptLegacy, params.newDraft, sessionGeneration])

  const retryAnnouncementPermission = useCallback(async () => {
    if (!availableBoardsRef.current.length || checkingAnnouncementPermission) return
    const requestId = ++loadSequence.current
    const requestedGeneration = sessionGeneration
    setCheckingAnnouncementPermission(true)
    try {
      const permissionResponse = await forumApi.discover(ANNOUNCEMENT_PERMISSION_QUERY)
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

  const saveSnapshot = useCallback((payload: DraftPayload, ensureCurrent: () => void) =>
    saveReplay.save(payload, async (snapshot) => {
      const id = lifecycleEditId.current
      const before = draftAcknowledged.current
      ensureCurrent()
      const saved = draftProtocol.current === 'v2' && id
        ? (await saveOwnerDraft(id, before?.version ?? null, snapshot)).draft
        : draftProtocol.current === 'legacy'
          ? await saveLegacyDraft(before, snapshot)
          : null
      ensureCurrent()
      if (!saved) throw new Error('DRAFT_SYNC_UNAVAILABLE')
      draftAcknowledged.current = saved
      draftKey.current = draftPayloadKey(snapshot)
      return saved
    }, error => error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429),
  [saveReplay])

  const saveDraft = useCallback(async () => {
    if (!hydrated.current || !boardId || editPostId || draftBusy.current || blockedRef.current || submitAttempt.current) return
    const persistedUrls = attachments.flatMap(item => item.remoteUrl ? [item.remoteUrl] : [])
    const hasFallback = attachments.some(item => item.staticLiveFallback && !item.remoteUrl)
    const initial = makeDraftPayload(boardId, title, richContent, persistedUrls, publishMode, scheduledLocal, expiryType)
    if (!hasFallback && (!shouldPersistPostDraft(initial) || (!saveReplay.hasPending && draftPayloadKey(initial) === draftKey.current))) return
    draftBusy.current = true
    setSaving(true)
    setNotice(previous => previous === LIVE_PHOTO_STATIC_NOTICE ? previous : null)
    const generation = sessionGenerationRef.current
    const ensure = () => {
      if (!mounted.current || generation !== sessionGenerationRef.current) throw new Error('DRAFT_SESSION_ENDED')
    }
    try {
      const imageUrls = (await Promise.all(attachments.map(async item => {
        if (item.remoteUrl) return item.remoteUrl
        return item.staticLiveFallback ? await uploadForDraftRef.current(item) : null
      }))).filter((url): url is string => Boolean(url))
      ensure()
      const payload = makeDraftPayload(boardId, title, richContent, imageUrls, publishMode, scheduledLocal, expiryType)
      if (!shouldPersistPostDraft(payload) || (!saveReplay.hasPending && draftPayloadKey(payload) === draftKey.current)) return
      await saveSnapshot(payload, ensure)
      setNotice(previous => previous === LIVE_PHOTO_STATIC_NOTICE ? previous : '草稿已同步')
    } catch (error) {
      if (!mounted.current || generation !== sessionGenerationRef.current) return
      if (error instanceof ApiError && error.status === 409) {
        blockedRef.current = true
        setDraftBlocked(true)
        setNotice('草稿已在其他设备更新或删除，当前内容仍保留在本页。请返回草稿箱重新打开。')
      } else setNotice(getUserFacingErrorMessage(error, '草稿同步失败，内容已保留，可稍后重试。'))
    } finally {
      draftBusy.current = false
      if (mounted.current && generation === sessionGenerationRef.current) setSaving(false)
    }
  }, [attachments, boardId, editPostId, expiryType, publishMode, richContent, saveReplay, saveSnapshot, scheduledLocal, title])
  useEffect(() => {
    saveRef.current = saveDraft
  }, [saveDraft])

  useEffect(() => {
    if (status === 'authenticated') void load()
  }, [load, sessionGeneration, status])

  const recheckDraft = useCallback(async () => {
    const id = lifecycleEditId.current
    const version = draftAcknowledged.current?.version
    if (!id || !version || draftProtocol.current !== 'v2' || !hydrated.current || blockedRef.current || draftBusy.current || rechecking.current || saveReplay.hasPending) return
    const generation = sessionGenerationRef.current
    const isCurrent = () => mounted.current && generation === sessionGenerationRef.current && !draftBusy.current
      && draftAcknowledged.current?.version === version
    rechecking.current = true
    try {
      const checked = await listOwnerDrafts({ ids: [id] })
      if (!isCurrent()) return
      const row = checked.rows.find(item => item.id === id)
      if (!row || row.state !== 'ACTIVE' || row.version !== version || !checked.writesEnabled) {
        if (submitAttempt.current && (row?.state === 'SUBMITTING' || row?.state === 'PUBLISHED')) {
          setNotice(row.state === 'PUBLISHED' ? '已收到发布结果，可以再次点发布确认原结果。' : '正在处理原提交，可返回草稿箱查看。')
          return
        }
        blockedRef.current = true
        setDraftBlocked(true)
        setNotice(row?.state === 'SUBMITTING' ? '草稿正在处理中，请返回草稿箱查看。' : '草稿已更新或已结束，当前内容仍保留在本页。请返回草稿箱刷新。')
      }
    } catch {
      // Lack of network is not terminal; retries stay bound to the same draft/version.
    } finally { rechecking.current = false }
  }, [saveReplay])

  useFocusEffect(useCallback(() => {
    if (editPostId) return
    void recheckDraft()
    const app = AppState.addEventListener('change', state => { if (state === 'active') void recheckDraft().then(() => saveRef.current()) })
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void recheckDraft().then(() => saveRef.current())
    }, 15000)
    return () => { app.remove(); clearInterval(timer) }
  }, [editPostId, recheckDraft]))

  useEffect(() => {
    if (!textCardTextEdited) setTextCardText(title)
  }, [textCardTextEdited, title])

  useEffect(() => {
    if (!hydrated.current || !boardId || editPostId || draftBlocked || submitPending) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    const content = richContentToPlainText(richContent)
    const imageUrls = attachments.flatMap((item) => item.remoteUrl ? [item.remoteUrl] : [])
    if (!shouldPersistPostDraft({ title, content, imageUrls })) return
    saveTimer.current = setTimeout(() => { void saveRef.current() }, 1000)
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current) }
  }, [attachments, boardId, draftBlocked, editPostId, expiryType, publishMode, richContent, scheduledLocal, submitPending, title])

  const pickImages = async () => {
    const apiGeneration = apiClient.getSessionGeneration()
    const isCurrent = () => mounted.current && apiGeneration === apiClient.getSessionGeneration()
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      Alert.alert('需要照片权限', '允许访问照片后，才能把图片附加到帖子。')
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos', 'livePhotos'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(2, (MAX_IMAGES - attachments.length) * 2),
      quality: 1,
    })
    if (!isCurrent() || result.canceled) return
    let selection: ReturnType<typeof classifyPostSelection>
    try {
      selection = classifyPostSelection(result.assets)
    } catch {
      setErrorMessage('无法读取所选原始照片，请重新选择完整文件')
      return
    }
    setErrorMessage(selection.unreadable ? '部分图片无法读取，请重新选择未添加的图片' : null)
    if (selection.unsupported) setNotice('未配对的视频未添加')
    for (const extra of selection.media.slice(MAX_IMAGES - attachments.length)) {
      removeExtractedFiles(extra.extracted)
    }
    const next = selection.media.slice(0, MAX_IMAGES - attachments.length).map(({ asset, kind, size, video, extracted, requestId, appleIdentifier, staticFallback }, index) => {
      const type = resolveImageMimeType(asset.mimeType, asset.uri)
      return {
        id: `${Date.now()}-${index}-${asset.uri}`,
        uri: extracted?.coverUri || asset.uri,
        name: resolveImageFilename(asset.fileName, asset.uri, type),
        type,
        size,
        width: asset.width,
        height: asset.height,
        ...(staticFallback ? { staticLiveFallback: true } : {}),
        ...(kind === 'live-photo' ? { live: { requestId, videoUri: extracted?.videoUri || video?.uri, videoName: video?.fileName || 'paired.mp4', extracted, appleIdentifier } } : {}),
        state: size > MAX_FILE_SIZE ? 'failed' as const : 'ready' as const,
        error: size > MAX_FILE_SIZE ? '图片及动态资源超过 20MB' : undefined,
      }
    })
    setAttachments((current) => [...current, ...next])
    // A downgraded selection is still usable immediately, like a normal image.
    // Upload only its still in the background so a normal draft can retain it.
    for (const item of next) {
      if (item.staticLiveFallback && item.state === 'ready') void uploadOne(item).catch(() => undefined)
    }
  }

  const removeImage = (id: string) => {
    const target = attachments.find((item) => item.id === id)
    removedAttachments.current.add(id)
    if (target?.remoteUrl) setRichContent((current) => removeRichTextImage(current, target.remoteUrl!))
    if (target?.live?.assetId && !target.remoteMediaId) void livePhotoApi.cancel(target.live.assetId).catch(() => undefined)
    if (target && !uploadingAttachments.current.has(id)) {
      removeExtractedFiles(target.live?.extracted)
      removeTemporaryFiles(target.live?.normalizedTemporaryUris)
      removeTemporaryFiles(target.fallbackTemporaryUri ? [target.fallbackTemporaryUri] : undefined)
    }
    setAttachments((current) => current.filter((item) => item.id !== id))
  }

  const uploadOne = (item: Attachment) => {
    if (item.remoteUrl) return Promise.resolve(item.remoteUrl)
    const pending = activeAttachmentUploads.current.get(item.id)
    if (pending) return pending
    const operation = uploadOneInternal(item).finally(() => activeAttachmentUploads.current.delete(item.id))
    activeAttachmentUploads.current.set(item.id, operation)
    return operation
  }

  const uploadOneInternal = async (item: Attachment) => {
    const generation = sessionGenerationRef.current
    const apiGeneration = apiClient.getSessionGeneration()
    const active = () => mounted.current && apiGeneration === apiClient.getSessionGeneration() && generation === sessionGenerationRef.current && !removedAttachments.current.has(item.id)
    const assertActive = () => { if (!active()) throw new Error('Upload cancelled') }
    const showStaticNotice = () => {
      if (!active() || staticLiveNoticeShown.current) return
      staticLiveNoticeShown.current = true
      setNotice(LIVE_PHOTO_STATIC_NOTICE)
    }
    const uploadStatic = async (still: Attachment) => {
      assertActive()
      if (still.size && still.size > MAX_FILE_SIZE) throw new ApiError(413, 'CONTENT_IMAGE_TOO_LARGE', '图片超过 20MB，请选择较小的图片')
      const form = new FormData()
      const file = new File(still.uri)
      const filename = resolveImageFilename(still.name, still.uri, still.type)
      form.append('file', file, filename)
      const response = await phase4Api.uploadContentImage(form)
      assertActive()
      setAttachments(current => current.map(row => row.id === item.id
        ? { ...still, state: 'uploaded', uri: response.url, remoteUrl: response.url, fallbackTemporaryUri: undefined }
        : row))
      if (still.fallbackTemporaryUri) removeTemporaryFiles([still.fallbackTemporaryUri])
      if (still.staticLiveFallback) showStaticNotice()
      return response.url
    }

    setAttachments(current => current.map(row => row.id === item.id ? { ...row, state: 'uploading', error: undefined } : row))
    uploadingAttachments.current.add(item.id)
    let still = item
    try {
      if (!item.live) return await uploadStatic(still)
      const live = item.live
      let assetId = live.assetId
      let normalizedUris = live.normalizedTemporaryUris
      let abandoned = false
      let cleanedAssetId: string | undefined
      const discard = (id?: string) => {
        if (id && id !== cleanedAssetId && apiGeneration === apiClient.getSessionGeneration() && generation === sessionGenerationRef.current) {
          cleanedAssetId = id
          void livePhotoApi.cancel(id).catch(() => undefined)
        }
      }
      const assertLiveActive = () => {
        assertActive()
        if (abandoned) throw new Error('Live photo attempt ended')
      }
      try {
        const asset = await withNativeLivePhotoDeadline(async () => {
          if (!assetId) {
            let coverUri = live.normalizedCoverUri || item.uri
            if (!live.normalizedCoverUri) {
              const prepared = await prepareLivePhotoCover({ uri: item.uri, width: item.width, height: item.height, appleIdentifier: live.appleIdentifier })
              if (prepared) {
                if (abandoned || !active()) {
                  removeTemporaryFiles(prepared.temporaryUris)
                  throw new Error('Live photo attempt ended')
                }
                normalizedUris = prepared.temporaryUris
                coverUri = prepared.uri
              }
            }
            assertLiveActive()
            const combinedBytes = new File(coverUri).size + (live.videoUri ? new File(live.videoUri).size : 0)
            if (combinedBytes > MAX_FILE_SIZE) throw new ApiError(413, 'CONTENT_IMAGE_TOO_LARGE', '照片和动态资源超过 20MB')
            const { asset: received } = await livePhotoApi.upload({
              coverUri, coverName: coverUri !== item.uri ? 'live-cover.jpg' : item.name, videoUri: live.videoUri,
              videoName: live.videoName || undefined, requestId: live.requestId,
            })
            assetId = received.id
            if (abandoned || !active()) discard(assetId)
            assertLiveActive()
          }
          return livePhotoApi.waitUntilReady(assetId, () => !abandoned && active())
        })
        assertActive()
        const marker = livePhotoMarker(asset.id)
        setAttachments(current => current.map(row => row.id === item.id
          ? { ...row, state: 'uploaded', remoteUrl: marker, uri: livePhotoUrl(asset.id, 'cover')!, live: { ...live, assetId: asset.id, extracted: undefined, normalizedCoverUri: undefined, normalizedTemporaryUris: undefined } }
          : row))
        removeExtractedFiles(live.extracted)
        removeTemporaryFiles(normalizedUris)
        return marker
      } catch {
        abandoned = true
        discard(assetId)
        removeTemporaryFiles(normalizedUris)
        if (!active()) {
          removeExtractedFiles(live.extracted)
          assertActive()
        }
        // Keep the original still (or the unmodified extracted HEIC cover),
        // never the normalized/re-encoded dynamic cover. Delete only the clip.
        if (live.extracted) removeTemporaryFiles([live.extracted.videoUri])
        still = {
          ...item, live: undefined, size: new File(item.uri).size, state: 'uploading',
          staticLiveFallback: true, fallbackTemporaryUri: live.extracted?.coverUri,
        }
        setAttachments(current => current.map(row => row.id === item.id ? still : row))
        return await uploadStatic(still)
      }
    } catch (error) {
      if (active()) {
        const message = getUserFacingErrorMessage(error, '图片上传失败，可点击重试')
        setAttachments(current => current.map(row => row.id === item.id ? { ...row, state: 'failed', error: message } : row))
      }
      throw error
    } finally {
      uploadingAttachments.current.delete(item.id)
      if (!active() && still.fallbackTemporaryUri) removeTemporaryFiles([still.fallbackTemporaryUri])
    }
  }

  useLayoutEffect(() => { uploadForDraftRef.current = uploadOne })

  const retryUpload = async (item: Attachment) => {
    const generation = sessionGenerationRef.current
    setErrorMessage(null)
    try {
      await uploadOne(item)
      // The upload path shows the fallback notice itself; do not override it with a dynamic-success message.
    } catch (error) {
      if (mounted.current && generation === sessionGenerationRef.current) {
        setErrorMessage(getUserFacingErrorMessage(error, '图片上传失败，可点击重试'))
      }
    }
  }

  const pickRichImage = async () => {
    const apiGeneration = apiClient.getSessionGeneration()
    const isCurrent = () => mounted.current && apiGeneration === apiClient.getSessionGeneration()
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
    if (!isCurrent() || result.canceled || !result.assets?.length) return null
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
      if (!isCurrent()) return null
      const response = await phase4Api.uploadContentImage(form)
      if (!isCurrent()) return null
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
      id: `text-card-${randomUUID()}`,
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
    if (publishing || draftBusy.current || blockedRef.current) return
    const priorAttempt = submitAttempt.current
    const cleanTitle = title.trim()
    const cleanContent = richContentToPlainText(richContent)
    if (!priorAttempt && !boardId) return setErrorMessage('请选择可发布分区')
    if (!priorAttempt && cleanTitle.length < 3) return setErrorMessage('标题不能少于 3 个字')
    if (!priorAttempt && cleanContent.length < 5) return setErrorMessage('正文不能少于 5 个字')
    if (!priorAttempt && !editPostId && publishMode === 'SCHEDULED') {
      const validation = validatePostSchedule(scheduledLocal, canScheduleNextDay)
      if (validation.error) return setErrorMessage(postScheduleErrorMessage(validation.error))
    }
    setErrorMessage(null)
    draftBusy.current = true
    if (saveTimer.current) clearTimeout(saveTimer.current)
    setPublishing(true)
    const generation = sessionGenerationRef.current
    const ensureCurrentSubmission = () => {
      if (!mounted.current || generation !== sessionGenerationRef.current) throw new Error('Publishing session ended')
    }
    const ensureAttachment = (item: Attachment) => {
      ensureCurrentSubmission()
      if (removedAttachments.current.has(item.id)) throw new Error('Attachment removed during upload')
    }
    try {
      if (editPostId) {
        const keepMediaIds = attachments.flatMap((item) => item.remoteMediaId ? [item.remoteMediaId] : [])
        const addImageUrls: string[] = []
        for (const item of attachments) {
          ensureAttachment(item)
          if (item.remoteMediaId) continue
          addImageUrls.push(await uploadOne(item))
          ensureAttachment(item)
        }
        ensureCurrentSubmission()
        await postsApi.update(editPostId, { boardId, title: cleanTitle, content: cleanContent, richContent, keepMediaIds, addImageUrls })
        publishPostMutation({ type: 'updated', postId: editPostId, patch: { title: cleanTitle, content: cleanContent, contentPreview: cleanContent } })
        editBaseline.current = currentEditSnapshot()
        setNotice('帖子已更新')
        router.back()
        return
      }
      let attempt = priorAttempt
      if (!attempt) {
        const urls: string[] = []
        for (const item of attachments) {
          ensureAttachment(item)
          urls.push(await uploadOne(item))
          ensureAttachment(item)
        }
        ensureCurrentSubmission()
        const protocol = draftProtocol.current
        if (!protocol) throw new Error('DRAFT_SYNC_UNAVAILABLE')
        const snapshot = makeDraftPayload(boardId, cleanTitle, richContent, urls, publishMode, scheduledLocal, expiryType)
        const draft = await saveSnapshot(snapshot, ensureCurrentSubmission)
        const scheduleFields = postPublishModePayload(publishMode, scheduledLocal, expiryType, canScheduleNextDay)
        attempt = { createKey: randomUUID().toLowerCase(), protocol, draft,
          payload: { boardId, title: cleanTitle, content: cleanContent, richContent, imageUrls: urls, ...scheduleFields } }
        submitAttempt.current = attempt
        setSubmitPending(true)
      }
      const response = await publishOwnerDraft(attempt)
      ensureCurrentSubmission()
      if (response.videoProcessingStatus === 'PROCESSING') {
        setNotice('正在处理原提交，草稿已保留。可返回草稿箱查看。')
        return
      }
      if (response.videoProcessingStatus === 'FAILED') {
        const check = attempt.protocol === 'v2' ? await listOwnerDrafts({ ids: [attempt.draft.id] }) : null
        ensureCurrentSubmission()
        if (check?.rows.some(row => row.id === attempt.draft.id && row.state === 'ACTIVE')) {
          blockedRef.current = true
          setDraftBlocked(true)
        }
        setNotice('处理未完成，原草稿已保留。请返回草稿箱确认后重新编辑。')
        return
      }
      if (attempt.protocol === 'v2') {
        const confirmed = await listOwnerDrafts({ ids: [attempt.draft.id] })
        ensureCurrentSubmission()
        if (!confirmed.rows.some(row => row.id === attempt!.draft.id && row.state === 'PUBLISHED')) {
          setNotice('正在确认原发布结果，草稿内容已保留。')
          return
        }
      }
      blockedRef.current = true
      submitAttempt.current = null
      setSubmitPending(false)
      if (attempt.payload.publishMode === 'SCHEDULED') {
        Alert.alert('已提交定时发布', response.message || '帖子已提交，审核通过后将按计划时间发布。', [
          { text: '查看待发布内容', onPress: () => router.replace('/scheduled-posts') },
          { text: '稍后查看', style: 'cancel', onPress: () => router.back() },
        ])
        return
      }
      router.replace(postDetailRoute(response.post.id, user?.uid))
    } catch (error) {
      if (!mounted.current || generation !== sessionGenerationRef.current) return
      const attempt = submitAttempt.current
      if (!attempt && !editPostId && error instanceof ApiError && error.status === 409) {
        blockedRef.current = true
        setDraftBlocked(true)
      }
      if (attempt && !priorAttempt && error instanceof ApiError && [400, 403, 422].includes(error.status)) {
        const check = await listOwnerDrafts(attempt.protocol === 'v2' ? { ids: [attempt.draft.id] } : {}).catch(() => null)
        if (!mounted.current || generation !== sessionGenerationRef.current) return
        const stillActive = attempt.protocol === 'v2'
          ? check?.rows.some(row => row.id === attempt.draft.id && row.state === 'ACTIVE' && row.version === attempt.draft.version)
          : check?.protocol === 'legacy' && check.legacy?.id === attempt.draft.id && check.legacy.version === attempt.draft.version
              && check.legacy.updatedAt === attempt.draft.updatedAt
        if (stillActive) { submitAttempt.current = null; setSubmitPending(false) }
      }
      setErrorMessage(getUserFacingErrorMessage(error, '暂未确认发布，当前内容已保留。'))
    } finally {
      draftBusy.current = false
      if (mounted.current && generation === sessionGenerationRef.current) setPublishing(false)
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

  const hasDraftContent = attachments.some(item => item.staticLiveFallback && !item.remoteUrl) || shouldPersistPostDraft({
    title,
    content: richContentToPlainText(richContent),
    imageUrls: attachments.flatMap((item) => item.remoteUrl ? [item.remoteUrl] : []),
  })

  const hasTextCard = attachments.some((item) => item.name.startsWith('ecfc-text-card-v1-'))
  const publishLabel = editPostId ? '保存修改' : submitPending ? '确认发布结果' : publishMode === 'SCHEDULED' ? '提交定时发布' : '发布'
  const expiryLabel = EXPIRY_CHOICES.find(([value]) => value === expiryType)?.[1] || '不限时'
  const controlsDisabled = publishing || submitPending
  const publishBlocked = publishing || saving || draftBlocked
  const settingsSummary = publishMode === 'SCHEDULED' ? ['定时', scheduledLocal.replace('T', ' '), expiryLabel].join(' · ') : '立即发布 · ' + expiryLabel

  return (
    <Screen>
      <View style={[styles.topBar, { borderColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={requestBack} style={styles.headerControl}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        <Text numberOfLines={1} style={[styles.topTitle, { color: theme.colors.text }]}>{editPostId ? '编辑帖子' : '发帖'}</Text>
        <View style={styles.headerActions}>
          {!editPostId ? <Pressable accessibilityRole="button" onPress={() => router.push('/drafts')} style={styles.headerControl}><Text style={[styles.action, { color: theme.colors.accent }]}>草稿</Text></Pressable> : null}
          <Pressable disabled={publishing || saving || draftBlocked} onPress={() => void publish()} testID="native-composer-publish" accessibilityRole="button" accessibilityLabel={publishLabel} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: publishBlocked ? 0.5 : 1 }]}>{publishing ? <ActivityIndicator color="#fff" /> : <Text numberOfLines={1} style={styles.primaryText}>{publishLabel}</Text>}</Pressable>
        </View>
      </View>
      {errorMessage ? <View accessibilityLiveRegion="polite" style={[styles.feedbackBanner, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={[styles.error, { color: theme.colors.danger }]}>{errorMessage}</Text></View> : null}
      {notice ? <View accessibilityLiveRegion="polite" style={styles.feedbackBanner}><Text style={[styles.notice, { color: theme.colors.textMuted }]}>{notice}{saving ? '…' : ''}</Text></View> : null}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView pointerEvents={publishing || submitPending ? 'none' : undefined} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>图片 <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{attachments.length}/{MAX_IMAGES}</Text></Text>
            <Pressable accessibilityRole="button" disabled={controlsDisabled || (attachments.length >= MAX_IMAGES && !hasTextCard)} onPress={() => { if (!textCardText.trim()) setTextCardText(title); setTextCardEditorOpen(true) }} style={styles.headerControl}><Text style={[styles.action, { color: attachments.length >= MAX_IMAGES && !hasTextCard ? theme.colors.textMuted : theme.colors.accent }]}>{hasTextCard ? '编辑文字卡片' : '文字卡片'}</Text></Pressable>
          </View>
          <ScrollView testID="native-composer-media-strip" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imageStrip} keyboardShouldPersistTaps="handled">
            {attachments.map((item) => <View key={item.id} style={styles.imageCell}>
              <Image source={[{ uri: resolveMediaUrl(item.uri) || item.uri,
                ...(item.live?.assetId && livePhotoId(item.uri) === item.live.assetId ? { headers: {
                  ...apiClient.getProtectedMediaHeaders(),
                  ...(apiClient.getAccessToken() ? { Authorization: `Bearer ${apiClient.getAccessToken()}` } : {}),
                } } : {}) }]} resizeMode="cover" style={[styles.preview, { backgroundColor: theme.colors.surfaceMuted }]} />
              {item.live ? <View style={{ position: 'absolute', top: 4, left: 4, borderRadius: 8, backgroundColor: '#111b', padding: 4 }}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>LIVE</Text></View> : null}
              <Pressable accessibilityRole="button" accessibilityLabel="移除图片" onPress={() => removeImage(item.id)} style={[styles.remove, { backgroundColor: theme.colors.danger }]}><Text style={styles.removeText}>×</Text></Pressable>
              {item.state === 'uploading' ? <View style={styles.imageOverlay}><ActivityIndicator color="#fff" /></View> : null}
              {item.state === 'failed' ? <Pressable accessibilityRole="button" accessibilityLabel="重试图片上传" onPress={() => void retryUpload(item)} style={[styles.retry, { backgroundColor: theme.colors.surface }]}><Text style={{ color: theme.colors.danger, fontSize: 12 }}>重试</Text></Pressable> : null}
            </View>)}
            {attachments.length < MAX_IMAGES ? <Pressable accessibilityRole="button" accessibilityLabel="从相册选择图片" disabled={controlsDisabled} onPress={() => void pickImages()} style={[styles.imageCell, styles.addMedia, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.accent, fontSize: 27, lineHeight: 30 }}>＋</Text><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>从相册选择</Text></Pressable> : null}
          </ScrollView>
          <View style={[styles.writingSection, { borderColor: theme.colors.border }]}>
            <TextInput testID="native-composer-title" accessibilityLabel="标题" editable={!controlsDisabled} maxLength={120} onChangeText={setTitle} placeholder="添加标题" placeholderTextColor={theme.colors.textMuted} style={[styles.titleInput, { color: theme.colors.text, borderColor: theme.colors.border }]} value={title} />
            <PostRichTextEditor value={richContent} onChange={setRichContent} onPickImage={pickRichImage} disabled={controlsDisabled} />
          </View>
          <View style={[styles.optionsSection, { borderColor: theme.colors.border }]}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>发布分区</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.boardChips}>
              {boards.map((board) => <Pressable key={board.id} accessibilityRole="button" accessibilityState={{ selected: board.id === boardId }} onPress={() => setBoardId(board.id)} style={[styles.chip, { borderColor: board.id === boardId ? theme.colors.accent : theme.colors.border, backgroundColor: board.id === boardId ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: board.id === boardId ? theme.colors.accent : theme.colors.textMuted }}>{board.name}</Text></Pressable>)}
            </ScrollView>
            {announcementPermissionError ? <View style={styles.permissionNotice}>
              <Text style={[styles.notice, { color: theme.colors.textMuted }]}>{announcementPermissionError}</Text>
              <Pressable accessibilityRole="button" disabled={checkingAnnouncementPermission} onPress={() => void retryAnnouncementPermission()}>
                <Text style={{ color: theme.colors.accent }}>{checkingAnnouncementPermission ? '正在重试…' : '重试'}</Text>
              </Pressable>
            </View> : null}
          </View>
          {!editPostId ? <View style={[styles.optionsSection, { borderColor: theme.colors.border }]}>
            <Pressable testID="native-composer-publish-settings" accessibilityRole="button" accessibilityState={{ expanded: publishSettingsOpen }} onPress={() => setPublishSettingsOpen(current => !current)} style={styles.settingsRow}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>发布设置</Text>
              <View style={styles.settingsSummary}><Text numberOfLines={2} style={[styles.counter, styles.settingsSummaryText, { color: theme.colors.textMuted }]}>{settingsSummary}</Text><Text style={{ color: theme.colors.accent, fontSize: 16 }}>{publishSettingsOpen ? '⌃' : '⌄'}</Text></View>
            </Pressable>
            {publishSettingsOpen ? <View testID="native-composer-publish-options" style={styles.expandedSettings}>
              <Text style={[styles.label, { color: theme.colors.textMuted }]}>发布方式</Text>
              <View style={styles.chips}>
                {([['IMMEDIATE', '立即发布'], ['SCHEDULED', '定时发布']] as const).map(([mode, label]) => <Pressable key={mode} accessibilityRole="button" accessibilityState={{ selected: publishMode === mode }} onPress={() => { setPublishMode(mode); if (mode === 'SCHEDULED' && !scheduledLocal) setScheduledLocal(defaultPostScheduleLocal()) }} style={[styles.chip, { borderColor: publishMode === mode ? theme.colors.accent : theme.colors.border, backgroundColor: publishMode === mode ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: publishMode === mode ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text></Pressable>)}
              </View>
              {publishMode === 'SCHEDULED' ? <>
                <Text style={[styles.metaNotice, { color: theme.colors.textMuted }]}>北京时间（Asia/Shanghai），需至少提前 30 分钟。普通用户可选择今天，具备 post_manage 权限的管理员可选择明天。</Text>
                <Text style={[styles.label, { color: theme.colors.textMuted }]}>发布时间日期</Text>
                <View style={styles.chips}>
                  {getPostScheduleDateChoices(canScheduleNextDay).map((choice) => {
                    const selected = scheduledLocal.slice(0, 10) === choice.value
                    return <Pressable key={choice.value} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setScheduledLocal((current) => updatePostScheduleDate(current || defaultPostScheduleLocal(), choice.value))} style={[styles.chip, { borderColor: selected ? theme.colors.accent : theme.colors.border, backgroundColor: selected ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: selected ? theme.colors.accent : theme.colors.textMuted }}>{choice.label} · {choice.value}</Text></Pressable>
                  })}
                </View>
                <Text style={[styles.label, { color: theme.colors.textMuted }]}>发布时间</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="选择计划发布时间" onPress={openScheduleTimePicker} style={[styles.input, styles.scheduleTimeButton, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}><Text style={{ color: theme.colors.text }}>{scheduledLocal.slice(11, 16) || '选择时间'}</Text><Text style={{ color: theme.colors.textMuted }}>选择北京时间</Text></Pressable>
              </> : null}
              <Text style={[styles.label, { color: theme.colors.textMuted }]}>帖子有效期（可选）</Text>
              <View style={styles.chips}>
                {EXPIRY_CHOICES.map(([value, label]) => <Pressable key={value || 'none'} accessibilityRole="button" accessibilityState={{ selected: expiryType === value }} onPress={() => setExpiryType(value)} style={[styles.chip, { borderColor: expiryType === value ? theme.colors.accent : theme.colors.border, backgroundColor: expiryType === value ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: expiryType === value ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text></Pressable>)}
              </View>
            </View> : null}
          </View> : null}
          {editPostId ? null : <View style={styles.draftActions}>
            <Pressable accessibilityRole="button" disabled={controlsDisabled || saving || draftBlocked || !hasDraftContent} onPress={() => void saveDraft()} style={styles.headerControl}><Text style={[styles.action, { color: controlsDisabled || saving || draftBlocked || !hasDraftContent ? theme.colors.textMuted : theme.colors.accent }]}>{saving ? '保存中…' : '手动保存草稿'}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push('/scheduled-posts')} style={styles.headerControl}><Text style={[styles.action, { color: theme.colors.accent }]}>定时发布记录 ›</Text></Pressable>
          </View>}
        </ScrollView>
      </KeyboardAvoidingView>
      <Modal visible={scheduleTimePickerVisible} transparent animationType="fade" onRequestClose={() => setScheduleTimePickerVisible(false)}>
        <View style={styles.timePickerShade}>
          <Pressable accessibilityRole="button" accessibilityLabel="关闭时间选择" onPress={() => setScheduleTimePickerVisible(false)} style={StyleSheet.absoluteFill} />
          <View style={[styles.timePickerCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <Text style={[styles.timePickerTitle, { color: theme.colors.text }]}>选择北京时间</Text>
            <View style={styles.timePickerColumns}>
              <ScrollView style={styles.timePickerColumn} contentContainerStyle={styles.timePickerOptions} showsVerticalScrollIndicator>
                {Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0')).map((hour) => {
                  const selected = scheduleTimeDraft.slice(0, 2) === hour
                  return <Pressable key={hour} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setScheduleTimeDraft(`${hour}:${scheduleTimeDraft.slice(3)}`)} style={[styles.timePickerOption, { backgroundColor: selected ? theme.colors.accentSoft : 'transparent' }]}><Text style={{ color: selected ? theme.colors.accent : theme.colors.text }}>{hour} 时</Text></Pressable>
                })}
              </ScrollView>
              <ScrollView style={styles.timePickerColumn} contentContainerStyle={styles.timePickerOptions} showsVerticalScrollIndicator>
                {Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0')).map((minute) => {
                  const selected = scheduleTimeDraft.slice(3) === minute
                  return <Pressable key={minute} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setScheduleTimeDraft(`${scheduleTimeDraft.slice(0, 2)}:${minute}`)} style={[styles.timePickerOption, { backgroundColor: selected ? theme.colors.accentSoft : 'transparent' }]}><Text style={{ color: selected ? theme.colors.accent : theme.colors.text }}>{minute} 分</Text></Pressable>
                })}
              </ScrollView>
            </View>
            <View style={styles.timePickerActions}>
              <Pressable accessibilityRole="button" onPress={() => setScheduleTimePickerVisible(false)} style={styles.timePickerAction}><Text style={{ color: theme.colors.textMuted }}>取消</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={applyScheduleTime} style={[styles.timePickerAction, { backgroundColor: theme.colors.accent }]}><Text style={styles.timePickerConfirm}>确定 {scheduleTimeDraft}</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  topBar: { minHeight: 56, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  back: { fontSize: 14, fontWeight: '600' },
  topTitle: { fontSize: 17, fontWeight: '800', flex: 1, textAlign: 'center' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  headerControl: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  action: { fontSize: 13, fontWeight: '600' },
  content: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 24 },
  feedbackBanner: { paddingHorizontal: 14, paddingVertical: 7 },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  counter: { fontSize: 12, lineHeight: 17, fontWeight: '400' },
  label: { marginTop: 4, marginBottom: 1, fontSize: 12, fontWeight: '600' },
  metaNotice: { fontSize: 12, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  boardChips: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  chip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7 },
  input: { minHeight: 42, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, fontSize: 16 },
  writingSection: { marginTop: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 4 },
  titleInput: { fontSize: 19, fontWeight: '700', minHeight: 48, paddingVertical: 7, paddingHorizontal: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  optionsSection: { paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, gap: 5 },
  settingsRow: { minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  settingsSummary: { flex: 1, alignItems: 'center', flexDirection: 'row', justifyContent: 'flex-end', gap: 7 },
  settingsSummaryText: { flexShrink: 1, textAlign: 'right' },
  expandedSettings: { gap: 7, paddingBottom: 7 },
  draftActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  scheduleTimeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timePickerShade: { flex: 1, justifyContent: 'center', paddingHorizontal: 20, backgroundColor: 'rgba(0,0,0,.45)' },
  timePickerCard: { maxHeight: '80%', borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  timePickerTitle: { fontSize: 17, fontWeight: '700', marginBottom: 12 },
  timePickerColumns: { flexDirection: 'row', gap: 12, height: 260 },
  timePickerColumn: { flex: 1 },
  timePickerOptions: { gap: 4 },
  timePickerOption: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  timePickerActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12 },
  timePickerAction: { minHeight: 44, minWidth: 80, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  timePickerConfirm: { color: '#fff', fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  permissionNotice: { marginTop: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  imageStrip: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  imageCell: { width: 84, height: 84, borderRadius: 8, overflow: 'hidden', position: 'relative' },
  addMedia: { borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 2 },
  preview: { width: '100%', height: '100%' },
  remove: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: '#fff', fontSize: 18, lineHeight: 20 },
  imageOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.45)' },
  retry: { position: 'absolute', bottom: 4, left: 4, paddingHorizontal: 8, paddingVertical: 5 },
  notice: { flexShrink: 1, fontSize: 12, lineHeight: 17 },
  error: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  primaryButton: { alignItems: 'center', minHeight: 40, minWidth: 65, paddingHorizontal: 11, justifyContent: 'center', borderRadius: 20 },
  primaryText: { color: '#fff', fontSize: 13, fontWeight: '700' },
})
