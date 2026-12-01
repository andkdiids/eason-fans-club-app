import { formatPublicUid } from '@/src/lib/user-identity'

export type ShareSource = 'app' | 'web'

export type GlobalShareTarget =
  | { kind: 'post'; postId: string; title: string; summary?: string | null; authorName?: string | null; authorAvatarUrl?: string | null; publishedAt?: string | null; imageUrl?: string | null; imageFallbackUrl?: string | null }
  | { kind: 'profile'; uid: number; nickname?: string | null; avatarUrl?: string | null; bio?: string | null }
  | { kind: 'badge'; name: string; rarityLabel?: string | null; uid: number; ownerName?: string | null; imageUrl?: string | null }
  | { kind: 'activity'; activityId: string; title: string; description?: string | null; date?: string | null; location?: string | null; imageUrl?: string | null; statusLabel?: string | null }
  | { kind: 'topicActivity'; activityId: string; title: string; description?: string | null; date?: string | null; imageUrl?: string | null; statusLabel?: string | null }
  | { kind: 'topic'; topicId: string; title: string; description?: string | null; imageUrl?: string | null }
  | { kind: 'clinic'; recordId: string; title: string; summary: string }
  | { kind: 'salon'; salonPostId: string; title?: string | null; summary?: string | null; imageUrl?: string | null }
  | { kind: 'prescription'; dateKey: string; songTitle: string }
  | { kind: 'musicAlbum'; albumId: string; title: string; summary?: string | null; imageUrl?: string | null }
  | { kind: 'musicSong'; songId: string; title: string; artist?: string | null; summary?: string | null; imageUrl?: string | null }
  | { kind: 'musicReview'; reviewId: string; title: string; summary?: string | null; imageUrl?: string | null }
  | { kind: 'musicTour'; tourId: string; title: string; summary?: string | null; imageUrl?: string | null }
  | { kind: 'musicConcert'; concertId: string; title: string; summary?: string | null; imageUrl?: string | null }

export type GlobalSharePayload = Readonly<{
  title: string
  message: string
  canonicalUrl: string | null
  deepLink: string | null
  imageUrl: string | null
  source: ShareSource
  sourceLabel: string
}>

export type GlobalShareLinkPayload = Readonly<{
  title: string
  message: string
  canonicalUrl: string
}>

export type GlobalShareAdapter = Readonly<{
  shareText: (payload: { title: string; message: string }) => Promise<unknown>
  isFileSharingAvailable: () => Promise<boolean>
  shareFile: (uri: string, options: { mimeType: string; dialogTitle: string; UTI: string; message: string }) => Promise<unknown>
}>

const WEB_ORIGIN = 'https://ecfc.fans'

export type PostShareMedia = Readonly<{ url?: string | null; thumbnail?: string | null }>

/** Keep the first post image as the hero, with its alternate rendition as a load fallback. */
export function firstPostImageCandidates(media: readonly PostShareMedia[] | null | undefined) {
  const first = media?.find((item) => Boolean(item.url?.trim() || item.thumbnail?.trim()))
  if (!first) return []
  return [first.url, first.thumbnail]
    .map((value) => value?.trim() || '')
    .filter((value, index, values) => Boolean(value) && values.indexOf(value) === index)
}

function safePathSegment(value: string, field: string) {
  const segment = value.trim()
  if (!segment || segment.length > 240 || /[\u0000-\u001f\u007f/?#]/u.test(segment)) throw new Error(`Invalid share ${field}`)
  return encodeURIComponent(segment)
}

/** Remove contact details and credentials before any user-facing text enters the sharesheet. */
export function sanitizeShareText(value: string, maxLength = 220) {
  return value
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/giu, '[已隐藏]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu, '[已隐藏]')
    .replace(/(?<!\d)(?:\+?\d[\d ()-]{7,}\d)(?!\d)/gu, '[已隐藏]')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, maxLength)
}

export function buildGlobalSharePayload(target: GlobalShareTarget, source: ShareSource = 'app'): GlobalSharePayload {
  let title: string
  let label: string
  let webPath: string | null = null
  let appPath: string | null = null

  switch (target.kind) {
    case 'post': {
      const id = safePathSegment(target.postId, 'post id')
      title = sanitizeShareText(target.title) || '帖子'
      const summary = sanitizeShareText(target.summary || '', 180)
      label = [`《${title}》`, target.authorName ? `发布者：${sanitizeShareText(target.authorName, 50)}` : '', summary].filter(Boolean).join('\n')
      webPath = `/posts/${id}`
      appPath = `/post/${id}`
      break
    }
    case 'profile': {
      const uid = formatPublicUid(target.uid)
      const name = sanitizeShareText(target.nickname || '') || '院友'
      title = '分享个人主页'
      label = `来看看 ${name} 的私家E院主页`
      webPath = `/user/${uid}`
      appPath = `/user/${uid}`
      if (target.bio) label += `\n${sanitizeShareText(target.bio, 100)}`
      label += `\nUID ${uid}`
      break
    }
    case 'badge': {
      const name = sanitizeShareText(target.name)
      if (!name) throw new Error('Invalid share badge name')
      const rarity = sanitizeShareText(target.rarityLabel || '', 30)
      title = '勋章分享'
      label = `勋章：${name}${rarity ? ` · ${rarity}` : ''}`
      const uid = formatPublicUid(target.uid)
      if (target.ownerName) label = `${label}\n获得者：${sanitizeShareText(target.ownerName, 50)}`
      webPath = `/user/${uid}/badges`
      break
    }
    case 'activity': {
      const id = safePathSegment(target.activityId, 'activity id')
      title = sanitizeShareText(target.title) || '活动'
      label = [
        title,
        sanitizeShareText(target.description || '', 180),
        sanitizeShareText(target.date || '', 90),
        sanitizeShareText(target.location || '', 120),
        sanitizeShareText(target.statusLabel || '', 40),
        '在私家E院查看活动详情',
      ].filter(Boolean).join('\n')
      webPath = `/activities/${id}`
      appPath = `/event-center/${id}`
      break
    }
    case 'topicActivity': {
      const id = safePathSegment(target.activityId, 'topic activity id')
      title = sanitizeShareText(target.title) || '话题活动'
      label = [
        `话题活动：${title}`,
        sanitizeShareText(target.description || '', 180),
        sanitizeShareText(target.date || '', 90),
        sanitizeShareText(target.statusLabel || '', 40),
        '在私家E院查看活动详情',
      ].filter(Boolean).join('\n')
      webPath = `/activities/${id}`
      appPath = `/activities/${id}`
      break
    }
    case 'topic': {
      const id = safePathSegment(target.topicId, 'topic id')
      title = sanitizeShareText(target.title) || '话题'
      label = [`话题：${title}`, sanitizeShareText(target.description || '', 160)].filter(Boolean).join('\n')
      webPath = `/topics/${id}`
      appPath = `/topic/${id}`
      break
    }
    case 'clinic': {
      const id = safePathSegment(target.recordId, 'clinic record id')
      title = sanitizeShareText(target.title) || '门诊病历'
      label = [title, sanitizeShareText(target.summary, 140)].filter(Boolean).join('\n')
      webPath = '/clinic/' + id
      appPath = webPath
      break
    }
    case 'salon': {
      const id = safePathSegment(target.salonPostId, 'salon id')
      title = sanitizeShareText(target.title || '') || '沙龙作品'
      label = [`沙龙作品：${title}`, sanitizeShareText(target.summary || '', 160)].filter(Boolean).join('\n')
      webPath = `/salon/${id}`
      // There is no Mobile Salon detail route in this release.
      break
    }
    case 'prescription': {
      if (!/^\d{4}-\d{2}-\d{2}$/u.test(target.dateKey)) throw new Error('Invalid prescription date')
      const song = sanitizeShareText(target.songTitle)
      if (!song) throw new Error('Invalid prescription title')
      title = '每日处方图片'
      label = `每日处方：${song} · ${target.dateKey.replaceAll('-', '.')}`
      // Prescription history is authenticated and user-scoped, so it is not a public share destination.
      break
    }
    case 'musicAlbum': {
      const id = safePathSegment(target.albumId, 'music album id')
      title = sanitizeShareText(target.title) || '专辑'
      label = [title, sanitizeShareText(target.summary || '', 160), '来自 EasMusic'].filter(Boolean).join('\n')
      webPath = `/music/album/${id}`
      appPath = `/easmusic/album/${id}`
      break
    }
    case 'musicSong': {
      const id = safePathSegment(target.songId, 'music song id')
      title = sanitizeShareText(target.title) || '歌曲'
      label = [title, target.artist ? `演唱：${sanitizeShareText(target.artist, 60)}` : '', sanitizeShareText(target.summary || '', 140), '来自 EasMusic'].filter(Boolean).join('\n')
      webPath = `/music/song/${id}`
      appPath = `/easmusic/song/${id}`
      break
    }
    case 'musicReview': {
      const id = safePathSegment(target.reviewId, 'music review id')
      title = sanitizeShareText(target.title) || '专辑鉴赏'
      label = [title, sanitizeShareText(target.summary || '', 160), '来自 EasMusic'].filter(Boolean).join('\n')
      webPath = `/music/reviews/${id}`
      appPath = `/easmusic/review/${id}`
      break
    }
    case 'musicTour': {
      const id = safePathSegment(target.tourId, 'music tour id')
      title = sanitizeShareText(target.title) || '巡演'
      label = [title, sanitizeShareText(target.summary || '', 160), '来自 EasMusic'].filter(Boolean).join('\n')
      webPath = `/music/live/tours/${id}`
      appPath = `/easmusic/tour/${id}`
      break
    }
    case 'musicConcert': {
      const id = safePathSegment(target.concertId, 'music concert id')
      title = sanitizeShareText(target.title) || '演唱会'
      label = [title, sanitizeShareText(target.summary || '', 160), '来自 EasMusic'].filter(Boolean).join('\n')
      webPath = `/music/live/concerts/${id}`
      appPath = `/easmusic/concert/${id}`
      break
    }
  }

  const canonicalUrl = webPath ? `${WEB_ORIGIN}${webPath}` : null
  const deepLink = appPath ? `ecfc://${appPath.replace(/^\//u, '')}` : null
  const imageUrl = 'imageUrl' in target && target.imageUrl ? target.imageUrl : 'avatarUrl' in target && target.avatarUrl ? target.avatarUrl : null
  const sourceLabel = source === 'app' ? '来自 私家E院 App' : '来自 私家E院 Web'
  const message = [label, sourceLabel, canonicalUrl].filter(Boolean).join('\n')
  return { title, message, canonicalUrl, deepLink, imageUrl, source, sourceLabel }
}

/** Link shares are text-only and always use the same public URL embedded in the image-card QR. */
export function buildGlobalShareLinkPayload(target: GlobalShareTarget): GlobalShareLinkPayload | null {
  const payload = buildGlobalSharePayload(target)
  if (!payload.canonicalUrl) return null

  let message: string
  switch (target.kind) {
    case 'post': {
      const title = sanitizeShareText(target.title) || '帖子'
      const author = target.authorName ? sanitizeShareText(target.authorName, 50) : '院友'
      message = [`《${title}》`, `${author} 发布于私家E院`, payload.canonicalUrl].join('\n')
      break
    }
    case 'profile': {
      const name = sanitizeShareText(target.nickname || '') || '院友'
      message = [`${name} 的私家E院主页`, payload.canonicalUrl].join('\n')
      break
    }
    case 'badge':
      message = [sanitizeShareText(target.name), '来自私家E院', payload.canonicalUrl].join('\n')
      break
    case 'activity': case 'topicActivity': case 'topic': case 'salon': case 'clinic':
      message = [payload.title, '来自私家E院', payload.canonicalUrl].join('\n')
      break
    case 'prescription':
      return null
    case 'musicAlbum': case 'musicSong': case 'musicReview': case 'musicTour': case 'musicConcert':
      message = [payload.title, '来自 EasMusic', payload.canonicalUrl].join('\n')
      break
  }

  return { title: payload.title, message, canonicalUrl: payload.canonicalUrl }
}

/** In-app messages use the existing authenticated text-message contract. */
export function buildGlobalShareFriendMessage(target: GlobalShareTarget, source: ShareSource = 'app') {
  return buildGlobalSharePayload(target, source).message
}

export function isShareablePublishedPost(moderationStatus?: string | null) {
  return moderationStatus === 'APPROVED'
}

/** Injectable boundary keeps the share builder verifiable without opening a native sharesheet in tests. */
export function createGlobalShareDispatcher(adapter: GlobalShareAdapter) {
  return async (target: GlobalShareTarget, imageUri?: string, source: ShareSource = 'app') => {
    const payload = buildGlobalSharePayload(target, source)

    if (imageUri) {
      if (!(await adapter.isFileSharingAvailable())) throw new Error('当前设备暂不支持分享文件。')
      await adapter.shareFile(imageUri, { mimeType: 'image/png', dialogTitle: payload.title, UTI: 'public.png', message: payload.message })
      return
    }

    await adapter.shareText({ title: payload.title, message: payload.message })
  }
}
