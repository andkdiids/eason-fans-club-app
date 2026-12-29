import {useNativePopupBlocker} from '@/src/lib/native-popup-priority'
import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { ActivityIndicator, Alert, Image, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useRouter } from 'expo-router'
import { captureRef } from 'react-native-view-shot'
import QRCode from 'react-native-qrcode-svg'
import { apiClient } from '@/src/api/client'
import { Avatar } from '@/src/components/Avatar'
import { buildGlobalShareFriendMessage, buildGlobalShareLinkPayload, buildGlobalSharePayload, firstPostImageCandidates, sanitizeShareText, type GlobalShareTarget, type ShareSource } from '@/src/lib/global-share'
import { copyGlobalShareLink, registerGlobalShareCardHandler, registerGlobalShareMenuHandler, shareGlobalImage, shareGlobalLink, shareGlobalText, type GlobalShareMenuRequest } from '@/src/lib/global-share-native'
import { capturePostShareTask } from '@/src/lib/post-share-task'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'

type ShareJob = { id: number; target: GlobalShareTarget; imageUri?: string; source: ShareSource; generation: number; finish: () => void }
type CardCopy = { summary: string; meta?: string }

function postDate(value?: string | null) {
  const match = /^(\d{4}-\d{2}-\d{2})/u.exec(value?.trim() || '')
  return match?.[1]
}

function copyFor(target: GlobalShareTarget): CardCopy {
  switch (target.kind) {
    case 'post': return { summary: sanitizeShareText(target.summary || '打开私家E院，查看帖子详情。', 180), meta: postDate(target.publishedAt) }
    case 'profile': return { summary: sanitizeShareText(target.bio || '来看看这位院友的私家E院主页。', 120) }
    case 'badge': return { summary: target.ownerName ? `获得者 · ${sanitizeShareText(target.ownerName, 40)}` : '一枚来自私家E院的勋章' }
    case 'activity': return { summary: sanitizeShareText(target.description || '打开私家E院，查看活动详情。', 140), meta: [target.date, target.location].filter(Boolean).map((value) => sanitizeShareText(value || '', 50)).join(' · ') }
    case 'topicActivity': return { summary: sanitizeShareText(target.description || '打开私家E院，查看活动详情。', 140), meta: target.date ? sanitizeShareText(target.date, 80) : undefined }
    case 'topic': return { summary: sanitizeShareText(target.description || '打开私家E院，查看话题内容。', 140) }
    case 'clinic': return { summary: sanitizeShareText(target.summary || '打开私家E院，查看门诊病历。', 140) }
    case 'salon': return { summary: sanitizeShareText(target.summary || '打开私家E院，欣赏这件沙龙作品。', 140) }
    case 'prescription': return { summary: '保存这一页，分享每日处方。' }
    case 'musicAlbum': case 'musicSong': case 'musicReview': case 'musicTour': case 'musicConcert': return { summary: sanitizeShareText(target.summary || '打开 EasMusic 查看详情。', 140) }
  }
}

function titleFor(target: GlobalShareTarget) {
  switch (target.kind) {
    case 'post': case 'activity': case 'topicActivity': case 'topic': case 'clinic': return sanitizeShareText(target.title, 80) || '私家E院'
    case 'profile': return sanitizeShareText(target.nickname || '', 50) || '院友主页'
    case 'badge': return sanitizeShareText(target.name, 60)
    case 'salon': return sanitizeShareText(target.title || '', 70) || '沙龙作品'
    case 'prescription': return sanitizeShareText(target.songTitle, 70)
    case 'musicAlbum': case 'musicSong': case 'musicReview': case 'musicTour': case 'musicConcert': return sanitizeShareText(target.title, 70) || 'EasMusic'
  }
}

function imageCandidatesFor(target: GlobalShareTarget, localImage?: string) {
  const candidates = localImage
    ? [localImage]
    : target.kind === 'post'
      ? firstPostImageCandidates([{ url: target.imageUrl, thumbnail: target.imageFallbackUrl }])
      : ['imageUrl' in target && target.imageUrl ? target.imageUrl : 'avatarUrl' in target && target.avatarUrl ? target.avatarUrl : null].filter((value): value is string => Boolean(value))

  return candidates.map((value) => resolveMediaUrl(value) || value)
}

export function GlobalShareCardProvider({ children }: PropsWithChildren) {
  const theme = useAppTheme()
  const router = useRouter()
  const { width: windowWidth } = useWindowDimensions()
  const cardRef = useRef<View>(null)
  const nextId = useRef(0)
  const activeId = useRef<number | null>(null)
  const activeJob = useRef<ShareJob | null>(null)
  const captureStartedFor = useRef<number | null>(null)
  const [job, setJob] = useState<ShareJob | null>(null)
  const [cardLaidOut, setCardLaidOut] = useState(false)
  const [imageSettled, setImageSettled] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [imageAttempt, setImageAttempt] = useState(0)
  const [authorAvatarSettled, setAuthorAvatarSettled] = useState(true)
  const [authorAvatarFailed, setAuthorAvatarFailed] = useState(false)
  const [captureError, setCaptureError] = useState(false)
  const [generating, setGenerating] = useState(false)
  const shareMenuGeneration = useRef<number | null>(null)
  const [shareMenuRequest, setShareMenuRequest] = useState<GlobalShareMenuRequest | null>(null)
  const [preparingImage, setPreparingImage] = useState(false)
  useNativePopupBlocker(Boolean(job||shareMenuRequest||preparingImage))
  const cardWidth = Math.max(220, Math.min(320, windowWidth - 36))
  const cardHeight = Math.round(cardWidth * 4 / 3)
  const payload = useMemo(() => job ? buildGlobalSharePayload(job.target, job.source) : null, [job])
  const cardTitle = job ? titleFor(job.target) : ''
  const cardCopy = useMemo(() => job ? copyFor(job.target) : null, [job])
  const imageCandidates = useMemo(() => job ? imageCandidatesFor(job.target, job.imageUri) : [], [job])
  const imageUri = imageCandidates[imageAttempt] || null
  const postTarget = job?.target.kind === 'post' ? job.target : null
  const hasPostImage = Boolean(postTarget && imageUri && !imageFailed)
  const authorName = postTarget?.authorName ? sanitizeShareText(postTarget.authorName, 50) : '院友'
  const authorAvatarUri = postTarget && !authorAvatarFailed ? postTarget.authorAvatarUrl : null
  const linkPayload = useMemo(() => shareMenuRequest ? buildGlobalShareLinkPayload(shareMenuRequest.target) : null, [shareMenuRequest])

  const finishJob = useCallback((id: number) => {
    const current = activeJob.current
    if (!current || current.id !== id) return
    activeJob.current = null
    activeId.current = null
    current.finish()
    setJob(null)
  }, [])

  const beginShare = useCallback((target: GlobalShareTarget, localImage?: string, source: ShareSource = 'app') => new Promise<void>((resolve, reject) => {
    if (activeId.current !== null) { reject(new Error('已有分享图片正在生成。')); return }
    const id = ++nextId.current
    activeId.current = id
    captureStartedFor.current = null
    const candidates = imageCandidatesFor(target, localImage)
    const needsAuthorAvatar = target.kind === 'post' && Boolean(target.authorAvatarUrl)
    setCardLaidOut(false)
    setImageAttempt(0)
    setImageSettled(candidates.length === 0)
    setImageFailed(false)
    setAuthorAvatarSettled(!needsAuthorAvatar)
    setAuthorAvatarFailed(false)
    setCaptureError(false)
    setGenerating(true)
    const nextJob = { id, target, imageUri: localImage, source, generation: apiClient.getSessionGeneration(), finish: resolve }
    activeJob.current = nextJob
    setJob(nextJob)
  }), [])

  useEffect(() => registerGlobalShareCardHandler(beginShare), [beginShare])

  const openShareMenu = useCallback((request: GlobalShareMenuRequest) => {
    shareMenuGeneration.current = apiClient.getSessionGeneration()
    setShareMenuRequest(request)
  }, [])
  useEffect(() => registerGlobalShareMenuHandler(openShareMenu), [openShareMenu])

  const closeShareMenu = useCallback(() => setShareMenuRequest(null), [])
  const shareToFriend = useCallback(() => {
    if (!shareMenuRequest) return
    if (shareMenuGeneration.current !== apiClient.getSessionGeneration()) { setShareMenuRequest(null); return }
    const { target, source = 'app' } = shareMenuRequest
    const payload = buildGlobalSharePayload(target, source)
    setShareMenuRequest(null)
    const task = capturePostShareTask(target)
    router.push({ pathname: '/contacts', params: { shareText: buildGlobalShareFriendMessage(target, source), shareTitle: payload.title, ...(task ? { sharePostId: task.postId, shareGeneration: String(task.generation) } : {}) } })
  }, [router, shareMenuRequest])
  const shareAsImage = useCallback(async () => {
    const request = shareMenuRequest
    if (!request) return
    const generation = shareMenuGeneration.current
    if (generation !== apiClient.getSessionGeneration()) { setShareMenuRequest(null); return }
    setShareMenuRequest(null)
    setPreparingImage(true)
    try {
      const localImage = request.imageUri || await request.prepareImage?.()
      if (generation !== apiClient.getSessionGeneration()) { setPreparingImage(false); return }
      const pendingShare = beginShare(request.target, localImage, request.source || 'app')
      setPreparingImage(false)
      await pendingShare
    } catch {
      setPreparingImage(false)
      Alert.alert('暂时无法准备分享图片', '请稍后重试。')
    }
  }, [beginShare, shareMenuRequest])
  const shareAsLink = useCallback(async () => {
    const request = shareMenuRequest
    if (!request || !linkPayload) return
    const generation = shareMenuGeneration.current
    if (generation !== apiClient.getSessionGeneration()) { setShareMenuRequest(null); return }
    setShareMenuRequest(null)
    try {
      await shareGlobalLink(request.target)
    } catch {
      try {
        if (generation !== apiClient.getSessionGeneration()) return
        await copyGlobalShareLink(request.target)
        Alert.alert('链接已复制', '分享面板无法打开，已将网页链接复制到剪贴板。')
      } catch {
        Alert.alert('暂时无法分享链接', '请稍后重试。')
      }
    }
  }, [linkPayload, shareMenuRequest])
  const copyLink = useCallback(async () => {
    if (!shareMenuRequest || !linkPayload) return
    if (shareMenuGeneration.current !== apiClient.getSessionGeneration()) { setShareMenuRequest(null); return }
    try {
      await copyGlobalShareLink(shareMenuRequest.target)
      setShareMenuRequest(null)
      Alert.alert('链接已复制')
    } catch {
      Alert.alert('复制失败', '请稍后重试。')
    }
  }, [linkPayload, shareMenuRequest])

  useEffect(() => {
    if (!job || imageCandidates.length === 0 || imageSettled) return
    const id = job.id
    const timeout = setTimeout(() => {
      if (activeId.current === id && !imageSettled) {
        setImageFailed(true)
        setImageSettled(true)
      }
    }, 15_000)
    return () => clearTimeout(timeout)
  }, [imageCandidates.length, imageSettled, job])

  useEffect(() => {
    if (!job || job.target.kind !== 'post' || !job.target.authorAvatarUrl || authorAvatarSettled) return
    const id = job.id
    const timeout = setTimeout(() => {
      if (activeId.current === id && !authorAvatarSettled) {
        setAuthorAvatarFailed(true)
        setAuthorAvatarSettled(true)
      }
    }, 15_000)
    return () => clearTimeout(timeout)
  }, [authorAvatarSettled, job])

  useEffect(() => {
    if (!job || !payload || !cardLaidOut || !imageSettled || !authorAvatarSettled || captureStartedFor.current === job.id) return
    const current = job
    captureStartedFor.current = current.id
    let active = true
    const generateAndShare = async () => {
      try {
        await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
        if (!cardRef.current) throw new Error('分享卡片暂不可用。')
        const uri = await captureRef(cardRef.current, { format: 'png', quality: 1, result: 'tmpfile', width: 1080, height: 1440 })
        if (!active || activeId.current !== current.id) return
        if (current.generation !== apiClient.getSessionGeneration()) { finishJob(current.id); return }
        await shareGlobalImage(uri, current.target, current.source)
        if (active) finishJob(current.id)
      } catch {
        if (active && activeId.current === current.id) {
          setGenerating(false)
          setCaptureError(true)
        }
      }
    }
    void generateAndShare()
    return () => { active = false }
  }, [authorAvatarSettled, cardLaidOut, finishJob, imageSettled, job, payload])

  const close = () => { if (job) finishJob(job.id) }
  const retryImage = () => {
    if (!job) return
    captureStartedFor.current = null
    setImageAttempt(0)
    setImageSettled(imageCandidates.length === 0)
    setImageFailed(false)
    setAuthorAvatarSettled(!(job.target.kind === 'post' && job.target.authorAvatarUrl))
    setAuthorAvatarFailed(false)
    setCaptureError(false)
    setCardLaidOut(false)
    setGenerating(true)
  }
  const onMainImageError = () => {
    if (imageAttempt + 1 < imageCandidates.length) {
      setImageSettled(false)
      setImageAttempt((current) => current + 1)
      return
    }
    setImageFailed(true)
    setImageSettled(true)
  }
  const markAuthorAvatarReady = () => setAuthorAvatarSettled(true)
  const shareTextFallback = async () => {
    if (!job) return
    if (job.generation !== apiClient.getSessionGeneration()) { finishJob(job.id); return }
    try { await shareGlobalText(job.target, job.source); finishJob(job.id) }
    catch { setCaptureError(true) }
  }

  return <>
    {children}
    <Modal visible={Boolean(shareMenuRequest)} transparent animationType="slide" onRequestClose={closeShareMenu}>
      <View style={styles.menuScrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭分享面板" onPress={closeShareMenu} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.shareSheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="global-share-menu">
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}><Text style={[styles.sheetTitle, { color: theme.colors.text }]}>分享</Text><Pressable accessibilityRole="button" onPress={closeShareMenu} hitSlop={10}><Text style={{ color: theme.colors.textMuted, fontSize: 15 }}>取消</Text></Pressable></View>
          <Pressable accessibilityRole="button" onPress={shareToFriend} style={[styles.shareOption, { borderColor: theme.colors.border }]}>
            <Text style={[styles.optionTitle, { color: theme.colors.text }]}>私信给好友</Text><Text style={[styles.optionSubtitle, { color: theme.colors.textMuted }]}>发送给私家E院好友</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => void shareAsImage()} style={[styles.shareOption, { borderColor: theme.colors.border }]}>
            <Text style={[styles.optionTitle, { color: theme.colors.text }]}>分享图片</Text><Text style={[styles.optionSubtitle, { color: theme.colors.textMuted }]}>生成带二维码的分享卡片</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={!linkPayload} onPress={() => void shareAsLink()} style={[styles.shareOption, { borderColor: theme.colors.border, opacity: linkPayload ? 1 : 0.48 }]}>
            <Text style={[styles.optionTitle, { color: theme.colors.text }]}>分享链接</Text><Text style={[styles.optionSubtitle, { color: theme.colors.textMuted }]}>{linkPayload ? '分享可直接打开的网页链接' : '此内容没有公开网页链接'}</Text>
          </Pressable>
          {linkPayload ? <Pressable accessibilityRole="button" accessibilityLabel="复制链接" onPress={() => void copyLink()} style={styles.copyLinkButton}><Text style={{ color: theme.colors.accent, fontWeight: '600' }}>复制链接</Text></Pressable> : null}
        </View>
      </View>
    </Modal>
    <Modal visible={preparingImage} transparent animationType="fade" onRequestClose={() => undefined}>
      <View style={styles.preparingScrim}><View style={[styles.preparingBox, { backgroundColor: theme.colors.surface }]}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.text, marginTop: 10 }}>正在准备分享图片…</Text></View></View>
    </Modal>
    <Modal visible={Boolean(job)} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.scrim}>
        <View style={[styles.dialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.statusRow}>
            <Text style={[styles.statusTitle, { color: theme.colors.text }]}>{captureError ? '图片卡片暂未生成' : imageFailed ? '原帖图片暂不可用' : '正在准备分享图片'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="关闭分享" onPress={close} hitSlop={10}><Text style={{ color: theme.colors.accent, fontSize: 20 }}>×</Text></Pressable>
          </View>
          <Text style={[styles.statusText, { color: theme.colors.textMuted }]}>{captureError ? '可以重试，或改为分享安全的文字链接。' : imageFailed ? '原图与备用缩略图均未能载入，已自动改用文字卡片。' : '正在生成图片卡片并准备分享…'}</Text>
          {job && payload && cardCopy ? <View style={{ width: cardWidth, height: cardHeight }}>
            <View ref={cardRef} collapsable={false} onLayout={() => setCardLaidOut(true)} style={[styles.card, { width: cardWidth, height: cardHeight }]} testID="global-share-card">
              <View style={styles.brandRow}>
                <Image accessibilityLabel="私家E院 Logo" source={require('../../assets/images/icon.png')} resizeMode="contain" style={styles.brandLogo} />
                <View style={styles.brandCopy}><Text style={styles.brand}>私家E院 ECFC</Text><Text style={styles.brandSub}>SHARE A MOMENT</Text></View>
              </View>
              <Text numberOfLines={2} style={styles.title}>{cardTitle}</Text>
              {postTarget ? <View style={styles.authorRow} testID="post-share-author">
                <Avatar uri={authorAvatarUri} label={authorName} size={34} onImageReady={markAuthorAvatarReady} />
                <View style={styles.authorCopy}>
                  <Text numberOfLines={1} style={styles.authorName}>{authorName}</Text>
                  {cardCopy.meta ? <Text numberOfLines={1} style={styles.authorDate}>{cardCopy.meta}</Text> : null}
                </View>
              </View> : null}
              {imageUri && !imageFailed ? <View style={[styles.mediaFrame, { height: Math.round(cardWidth * 0.46) }]} testID={postTarget ? 'post-share-image' : 'share-card-image'}>
                <Image key={`${job.id}-${imageAttempt}`} source={{ uri: imageUri }} resizeMode="contain" onLoad={() => setImageSettled(true)} onError={onMainImageError} style={job.target.kind === 'profile' ? styles.avatar : styles.media} />
              </View> : null}
              <Text numberOfLines={hasPostImage ? 3 : 5} style={styles.summary}>{cardCopy.summary}</Text>
              {cardCopy.meta && !postTarget ? <Text numberOfLines={1} style={styles.meta}>{cardCopy.meta}</Text> : null}
              <View style={styles.footer}>
                {payload.canonicalUrl ? <>
                  <View style={styles.qrCopy}><Text style={styles.qrTitle}>扫码查看</Text><Text numberOfLines={2} style={styles.qrUrl}>{payload.canonicalUrl.replace(/^https:\/\//u, '')}</Text><Text style={styles.sourceLabel}>{payload.sourceLabel}</Text></View>
                  <QRCode value={payload.canonicalUrl} size={62} quietZone={6} ecl="H" color="#171717" backgroundColor="#FFFFFF" />
                </> : <Text style={styles.sourceOnly}>{payload.sourceLabel}</Text>}
              </View>
            </View>
          </View> : null}
          <View style={styles.actions}>
            {captureError ? <Pressable accessibilityRole="button" onPress={retryImage} style={[styles.secondaryButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>重试</Text></Pressable> : null}
            {captureError ? <Pressable accessibilityRole="button" onPress={() => void shareTextFallback()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent }]}><Text style={styles.primaryText}>分享文字内容</Text></Pressable> : <View style={styles.progressAction}><ActivityIndicator size="small" color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>{generating ? '生成并打开分享面板…' : '正在加载图片…'}</Text></View>}
          </View>
        </View>
      </View>
    </Modal>
  </>
}

const styles = StyleSheet.create({
  menuScrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12, 20, 28, 0.42)' },
  shareSheet: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: StyleSheet.hairlineWidth, gap: 10 },
  sheetHandle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: '#A7ADB2', marginBottom: 3 },
  sheetHeader: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  sheetTitle: { fontSize: 18, fontWeight: '800' },
  shareOption: { minHeight: 58, paddingHorizontal: 14, paddingVertical: 9, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, justifyContent: 'center' },
  optionTitle: { fontSize: 15, fontWeight: '700' },
  optionSubtitle: { fontSize: 12, marginTop: 3 },
  copyLinkButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  preparingScrim: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(12,20,28,.25)' },
  preparingBox: { minWidth: 200, paddingHorizontal: 24, paddingVertical: 20, borderRadius: 12, alignItems: 'center' },
  scrim: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(12, 20, 28, 0.48)', padding: 16 },
  dialog: { maxWidth: '100%', maxHeight: '100%', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, gap: 8 },
  statusRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusTitle: { fontSize: 16, fontWeight: '700' },
  statusText: { alignSelf: 'flex-start', fontSize: 12, lineHeight: 18 },
  card: { overflow: 'hidden', padding: 15, backgroundColor: '#F8F7F3', borderRadius: 10, justifyContent: 'space-between' },
  brandRow: { height: 36, flexDirection: 'row', alignItems: 'center' },
  brandLogo: { width: 32, height: 32, borderRadius: 7 },
  brandCopy: { marginLeft: 8 },
  brand: { color: '#172A3A', fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  brandSub: { color: '#78828A', fontSize: 6, letterSpacing: 1.2, marginTop: 1 },
  title: { color: '#17212B', fontSize: 19, lineHeight: 24, fontWeight: '800', marginTop: 4 },
  authorRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', marginTop: 3, gap: 8 },
  authorCopy: { flex: 1, minWidth: 0 },
  authorName: { color: '#26333C', fontSize: 11, fontWeight: '700' },
  authorDate: { color: '#78828A', fontSize: 8, marginTop: 2 },
  mediaFrame: { width: '100%', marginVertical: 6, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 7, backgroundColor: '#FFFFFF' },
  media: { width: '100%', height: '100%' },
  avatar: { width: 92, height: 92, borderRadius: 46 },
  summary: { color: '#3F474D', fontSize: 10, lineHeight: 15 },
  meta: { color: '#737B80', fontSize: 8, marginTop: 3 },
  footer: { minHeight: 70, marginTop: 8, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#D8D6D0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qrCopy: { flex: 1, paddingRight: 8 },
  qrTitle: { color: '#172A3A', fontSize: 10, fontWeight: '700' },
  qrUrl: { color: '#737B80', fontSize: 7, marginTop: 3 },
  sourceLabel: { color: '#78828A', fontSize: 7, marginTop: 3 },
  sourceOnly: { color: '#78828A', fontSize: 9 },
  actions: { width: '100%', minHeight: 42, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  progressAction: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' },
  secondaryButton: { minHeight: 40, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { minHeight: 40, paddingHorizontal: 14, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
})
