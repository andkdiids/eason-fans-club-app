import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { captureRef } from 'react-native-view-shot'
import QRCode from 'react-native-qrcode-svg'
import { buildGlobalSharePayload, sanitizeShareText, type GlobalShareTarget } from '@/src/lib/global-share'
import { registerGlobalShareCardHandler, shareGlobalImage, shareGlobalText } from '@/src/lib/global-share-native'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'

type ShareJob = { id: number; target: GlobalShareTarget; imageUri?: string; finish: () => void }
type CardCopy = { eyebrow: string; summary: string; meta?: string }

function copyFor(target: GlobalShareTarget): CardCopy {
  switch (target.kind) {
    case 'post': return { eyebrow: target.authorName ? `发布者 · ${sanitizeShareText(target.authorName, 40)}` : '院友动态', summary: sanitizeShareText(target.summary || '打开私家E院，查看帖子详情。', 160) }
    case 'profile': return { eyebrow: `UID ${String(target.uid).padStart(5, '0')}`, summary: sanitizeShareText(target.bio || '来看看这位院友的私家E院主页。', 120) }
    case 'badge': return { eyebrow: target.rarityLabel ? `勋章 · ${sanitizeShareText(target.rarityLabel, 24)}` : '勋章收藏', summary: target.ownerName ? `获得者 · ${sanitizeShareText(target.ownerName, 40)}` : '一枚来自私家E院的勋章' }
    case 'activity': return { eyebrow: target.statusLabel ? `活动 · ${sanitizeShareText(target.statusLabel, 24)}` : '活动中心', summary: sanitizeShareText(target.description || '打开私家E院，查看活动详情。', 140), meta: [target.date, target.location].filter(Boolean).map((value) => sanitizeShareText(value || '', 50)).join(' · ') }
    case 'topicActivity': return { eyebrow: target.statusLabel ? `话题活动 · ${sanitizeShareText(target.statusLabel, 24)}` : '话题活动', summary: sanitizeShareText(target.description || '打开私家E院，查看活动详情。', 140), meta: target.date ? sanitizeShareText(target.date, 80) : undefined }
    case 'topic': return { eyebrow: '话题', summary: sanitizeShareText(target.description || '打开私家E院，查看话题内容。', 140) }
    case 'salon': return { eyebrow: '沙龙作品', summary: sanitizeShareText(target.summary || '打开私家E院，欣赏这件沙龙作品。', 140) }
    case 'prescription': return { eyebrow: `每日处方 · ${target.dateKey.replaceAll('-', '.')}`, summary: '保存这一页，扫码查看处方记录。' }
  }
}

function titleFor(target: GlobalShareTarget) {
  switch (target.kind) {
    case 'post': case 'activity': case 'topicActivity': case 'topic': return sanitizeShareText(target.title, 80) || '私家E院'
    case 'profile': return sanitizeShareText(target.nickname || '', 50) || '院友主页'
    case 'badge': return sanitizeShareText(target.name, 60)
    case 'salon': return sanitizeShareText(target.title || '', 70) || '沙龙作品'
    case 'prescription': return sanitizeShareText(target.songTitle, 70)
  }
}

function imageFor(target: GlobalShareTarget, localImage?: string) {
  const candidate = localImage || ('imageUrl' in target ? target.imageUrl || null : 'avatarUrl' in target ? target.avatarUrl || null : null)
  return candidate ? resolveMediaUrl(candidate) || candidate : null
}

export function GlobalShareCardProvider({ children }: PropsWithChildren) {
  const theme = useAppTheme()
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
  const [captureError, setCaptureError] = useState(false)
  const [generating, setGenerating] = useState(false)
  const cardWidth = Math.max(220, Math.min(320, windowWidth - 36))
  const cardHeight = Math.round(cardWidth * 4 / 3)
  const payload = useMemo(() => job ? buildGlobalSharePayload(job.target) : null, [job])
  const cardTitle = job ? titleFor(job.target) : ''
  const cardCopy = useMemo(() => job ? copyFor(job.target) : null, [job])
  const imageUri = job ? imageFor(job.target, job.imageUri) : null

  const finishJob = useCallback((id: number) => {
    const current = activeJob.current
    if (!current || current.id !== id) return
    activeJob.current = null
    activeId.current = null
    current.finish()
    setJob(null)
  }, [])
  const beginShare = useCallback((target: GlobalShareTarget, localImage?: string) => new Promise<void>((resolve, reject) => {
    if (activeId.current !== null) { reject(new Error('已有分享图片正在生成。')); return }
    const id = ++nextId.current
    activeId.current = id
    captureStartedFor.current = null
    setCardLaidOut(false)
    setImageSettled(!imageFor(target, localImage))
    setImageFailed(false)
    setCaptureError(false)
    setGenerating(true)
    const nextJob = { id, target, imageUri: localImage, finish: resolve }
    activeJob.current = nextJob
    setJob(nextJob)
  }), [])

  useEffect(() => registerGlobalShareCardHandler(beginShare), [beginShare])

  useEffect(() => {
    if (!job || !imageUri || imageSettled) return
    const id = job.id
    const timeout = setTimeout(() => {
      if (activeId.current === id && !imageSettled) {
        setImageFailed(true)
        setImageSettled(true)
      }
    }, 15_000)
    return () => clearTimeout(timeout)
  }, [imageSettled, imageUri, job])

  useEffect(() => {
    if (!job || !payload?.webUrl || !cardLaidOut || !imageSettled || captureStartedFor.current === job.id) return
    const current = job
    captureStartedFor.current = current.id
    let active = true
    const generateAndShare = async () => {
      try {
        await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
        if (!cardRef.current) throw new Error('分享卡片暂不可用。')
        const uri = await captureRef(cardRef.current, { format: 'png', quality: 1, result: 'tmpfile', width: 1080, height: 1440 })
        if (!active || activeId.current !== current.id) return
        await shareGlobalImage(uri, current.target)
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
  }, [cardLaidOut, finishJob, imageSettled, job, payload?.webUrl])

  const close = () => { if (job) finishJob(job.id) }
  const retryImage = () => {
    setImageSettled(!imageUri)
    setImageFailed(false)
    setCaptureError(false)
    captureStartedFor.current = null
    setCardLaidOut(false)
    setImageAttempt((value) => value + 1)
    setGenerating(true)
  }
  const shareTextFallback = async () => {
    if (!job) return
    try { await shareGlobalText(job.target); finishJob(job.id) }
    catch { setCaptureError(true) }
  }

  return <>
    {children}
    <Modal visible={Boolean(job)} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.scrim}>
        <View style={[styles.dialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.statusRow}>
            <Text style={[styles.statusTitle, { color: theme.colors.text }]}>{captureError ? '图片卡片暂未生成' : imageFailed ? '部分图片暂不可用' : '正在准备分享图片'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="关闭分享" onPress={close} hitSlop={10}><Text style={{ color: theme.colors.accent, fontSize: 20 }}>×</Text></Pressable>
          </View>
          <Text style={[styles.statusText, { color: theme.colors.textMuted }]}>{captureError ? '可以重试，或改为分享安全的文字链接。' : imageFailed ? '关联图片未能载入，卡片将使用品牌占位图。' : '正在生成带可扫描二维码的图片卡片…'}</Text>
          {job && payload?.webUrl && cardCopy ? <View style={{ width: cardWidth, height: cardHeight }}>
            <View ref={cardRef} collapsable={false} onLayout={() => setCardLaidOut(true)} style={[styles.card, { width: cardWidth, height: cardHeight }]}>
              <View style={styles.brandRow}><View><Text style={styles.brand}>私家E院 ECFC</Text><Text style={styles.brandSub}>SHARE A MOMENT</Text></View><View style={styles.brandMark}><Text style={styles.brandMarkText}>E</Text></View></View>
              <Text numberOfLines={2} style={styles.title}>{cardTitle}</Text>
              <View style={styles.mediaFrame}>
                {imageUri && !imageFailed ? <Image key={`${job.id}-${imageAttempt}`} source={{ uri: imageUri }} resizeMode="contain" onLoadEnd={() => setImageSettled(true)} onError={() => { setImageFailed(true); setImageSettled(true) }} style={job.target.kind === 'profile' ? styles.avatar : styles.media} /> : <View style={styles.placeholder}><Text style={styles.placeholderMark}>✦</Text><Text style={styles.placeholderText}>私家E院</Text></View>}
              </View>
              <Text numberOfLines={4} style={styles.summary}>{cardCopy.summary}</Text>
              {cardCopy.meta ? <Text numberOfLines={1} style={styles.meta}>{cardCopy.meta}</Text> : null}
              <View style={styles.footer}>
                <View style={styles.qrCopy}><Text style={styles.qrTitle}>扫码查看</Text><Text numberOfLines={2} style={styles.qrUrl}>{payload.webUrl.replace(/^https:\/\//u, '')}</Text></View>
                <QRCode value={payload.webUrl} size={62} quietZone={6} ecl="H" color="#171717" backgroundColor="#FFFFFF" />
              </View>
            </View>
          </View> : null}
          <View style={styles.actions}>
            {captureError ? <Pressable accessibilityRole="button" onPress={retryImage} style={[styles.secondaryButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>重试</Text></Pressable> : null}
            {imageFailed && !captureError ? <Pressable accessibilityRole="button" onPress={() => { captureStartedFor.current = null; setCaptureError(false); setGenerating(true); setCardLaidOut(true) }} style={[styles.secondaryButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>无图继续</Text></Pressable> : null}
            {captureError ? <Pressable accessibilityRole="button" onPress={() => void shareTextFallback()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent }]}><Text style={styles.primaryText}>分享文字链接</Text></Pressable> : <View style={styles.progressAction}><ActivityIndicator size="small" color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>{generating ? '生成并打开分享面板…' : '正在加载图片…'}</Text></View>}
          </View>
        </View>
      </View>
    </Modal>
  </>
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(12, 20, 28, 0.48)', padding: 16 },
  dialog: { maxWidth: '100%', maxHeight: '100%', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, gap: 8 },
  statusRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusTitle: { fontSize: 16, fontWeight: '700' },
  statusText: { alignSelf: 'flex-start', fontSize: 12, lineHeight: 18 },
  card: { overflow: 'hidden', padding: 15, backgroundColor: '#F8F7F3', borderRadius: 10, justifyContent: 'space-between' },
  brandRow: { height: 28, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: '#172A3A', fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  brandSub: { color: '#78828A', fontSize: 6, letterSpacing: 1.2, marginTop: 1 },
  brandMark: { width: 23, height: 23, borderRadius: 12, borderWidth: 1, borderColor: '#C6A45B', alignItems: 'center', justifyContent: 'center' },
  brandMarkText: { color: '#9D7C35', fontSize: 13, fontWeight: '800' },
  title: { color: '#17212B', fontSize: 19, lineHeight: 24, fontWeight: '800', marginTop: 4 },
  mediaFrame: { flex: 1, minHeight: 96, marginVertical: 7, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 7, backgroundColor: '#FFFFFF' },
  media: { width: '100%', height: '100%' },
  avatar: { width: 92, height: 92, borderRadius: 46 },
  placeholder: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF0F0' },
  placeholderMark: { color: '#B49755', fontSize: 34 },
  placeholderText: { color: '#64727A', fontSize: 10, letterSpacing: 1 },
  summary: { color: '#3F474D', fontSize: 10, lineHeight: 15 },
  meta: { color: '#737B80', fontSize: 8, marginTop: 3 },
  footer: { minHeight: 68, marginTop: 8, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#D8D6D0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qrCopy: { flex: 1, paddingRight: 8 },
  qrTitle: { color: '#172A3A', fontSize: 10, fontWeight: '700' },
  qrUrl: { color: '#737B80', fontSize: 7, marginTop: 3 },
  actions: { width: '100%', minHeight: 42, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  progressAction: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' },
  secondaryButton: { minHeight: 40, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { minHeight: 40, paddingHorizontal: 14, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
})
