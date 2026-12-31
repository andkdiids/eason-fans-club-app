import { memo, useEffect, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Avatar } from '@/src/components/Avatar'
import { LiveMedia } from '@/src/components/LiveMedia'
import { livePhotoId } from '@/src/lib/live-media'
import { PostLikeButton } from '@/src/components/PostLikeButton'
import { apiClient } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { usePublicCachedImage } from '@/src/lib/use-public-cached-image'
import { postMediaCover, protectedPostCover, scopedPostCoverSource, staticPostCover } from '@/src/lib/post-cover'
import { plazaPostImageAspectRatio, plazaTextCardCopy, plazaTextContentAreaHeight } from '@/src/lib/plaza-card-layout'
import { plazaPinLabel, plazaPinPillWidth, plazaPinInlineWidth, PLAZA_PIN_HEIGHT, PLAZA_PIN_FONT_SIZE } from '@/src/lib/plaza-pinned'
import { formatServerDate } from '@/src/lib/date'
import { profileRouteForUid } from '@/src/lib/user-identity'
import type { PostSummary } from '@/src/types/post'
import { useAppTheme } from '@/src/theme'

/** Extra display fields already returned by the discovery API; this does not change its contract. */
export type PlazaDisplayPost = PostSummary & {
  contentImages?: string[]
  cover?: { url: string; candidates?: string[]; videoUrl?: string | null; width?: number | null; height?: number | null } | null
  media?: { id: string; type?: string; url: string; videoUrl?: string | null; thumbnail?: string | null; width?: number | null; height?: number | null; sortOrder?: number }[]
  sticker?: { url: string; type?: string } | null
}

function plazaPostCoverCandidates(post: PlazaDisplayPost) {
  const cover = staticPostCover(post.cover?.url)
  if (cover) {
    const identity = protectedPostCover(cover)
    return [...new Set([cover, ...(post.cover?.candidates || []).map(staticPostCover).filter((url): url is string => {
      if (!url) return false
      const reference = protectedPostCover(url)
      return !reference || !identity || (reference.id === identity.id && reference.kind === identity.kind)
    })])]
  }
  const inline = staticPostCover(post.contentImages?.[0])
  if (inline) return [inline]
  const first = post.media?.map(row => postMediaCover(row)).find(row => row.candidates.length)
  if (first) return first.candidates
  const sticker = staticPostCover(post.sticker?.url || post.stickerUrl)
  return sticker ? [sticker] : []
}

export function plazaPostCover(post: PlazaDisplayPost) {
  return plazaPostCoverCandidates(post)[0] || null
}

export const PlazaMasonryCard = memo(function PlazaMasonryCard({ post, columnWidth, onPress, onLike, likePending = false, onLayoutHeight }: {
  post: PlazaDisplayPost
  columnWidth: number
  onPress: () => void
  onLike?: () => void
  likePending?: boolean
  onLayoutHeight?: (height: number) => void
}) {
  const theme = useAppTheme()
  const router = useRouter()
  const { sessionGeneration } = useAuth()
  const [coverIndex, setCoverIndex] = useState(0)
  const candidates = plazaPostCoverCandidates(post)
  const rawCover = candidates[coverIndex] || null
  const source = scopedPostCoverSource(rawCover, sessionGeneration, apiClient.getAccessToken(), apiClient.getProtectedMediaHeaders())
  // Discovery only returns currently public posts; protected cover endpoints still use the original account-fenced no-store source.
  const cache = usePublicCachedImage('browse', !protectedPostCover(rawCover) && !livePhotoId(rawCover) ? source?.uri || null : null)
  const hasMedia = candidates.length > 0
  const imageFailed = !source
  const displayName = post.author.displayName?.trim() || post.author.nickname
  const ratio = plazaPostImageAspectRatio(post)
  const textAreaHeight = plazaTextContentAreaHeight(columnWidth)
  const textCopy = plazaTextCardCopy(post)
  const pinLabel = plazaPinLabel(post)
  const topicActivity = post.activity?.type === 'TOPIC_ACTIVITY' ? post.activity : null
  const topicRewards = [topicActivity?.rewardPoints ? `${topicActivity.rewardPoints} 挂号费` : null, (topicActivity?.rewardBadgeCount || topicActivity?.rewardBadgeIds?.length) ? `${topicActivity.rewardBadgeCount || topicActivity.rewardBadgeIds?.length} 枚勋章` : null].filter(Boolean).join(' · ')

  useEffect(() => {
    setCoverIndex(0)
  }, [post.id, post.cover?.url, sessionGeneration])

  return <View
    onLayout={(event) => onLayoutHeight?.(event.nativeEvent.layout.height)}
    style={[styles.card, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.card }]}
  >
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`打开帖子：${post.title}`}
      onPress={onPress}
      style={({ pressed }) => [styles.postBody, { opacity: pressed ? 0.9 : 1 }]}
      testID={`plaza-post-body-${post.id}`}
    >
      {hasMedia ? imageFailed ? (
        <View style={[styles.imageFallback, { aspectRatio: ratio, backgroundColor: theme.colors.surfaceMuted }]}>
          <Text style={[styles.imageFallbackText, { color: theme.colors.textMuted }]}>图片暂不可用</Text>
        </View>
      ) : (
        <View style={[styles.imageFrame, { aspectRatio: ratio, backgroundColor: theme.colors.surfaceMuted }]}>
          {livePhotoId(rawCover) ? <LiveMedia key={sessionGeneration + ':' + rawCover} cover={rawCover!} video={post.cover?.videoUrl} onOpen={onPress} onCoverError={() => setCoverIndex(current => current === coverIndex ? current + 1 : current)} style={StyleSheet.absoluteFill} /> : <Image
            accessibilityLabel="帖子图片"
            key={sessionGeneration + ':' + rawCover}
            source={cache.local && cache.displayUri ? [{ uri: cache.displayUri }] : cache.displayUri || protectedPostCover(rawCover) ? (source ? [source] : undefined) : undefined}
            resizeMode="cover"
            onError={() => { if (!cache.failCached()) setCoverIndex(current => current === coverIndex ? current + 1 : current) }}
            style={styles.image}
          />}
        </View>
      ) : (
        <View testID="plaza-text-content-area" style={[styles.textContentArea, { height: textAreaHeight, backgroundColor: theme.colors.surfaceMuted }]}>
          {textCopy.body ? <Text numberOfLines={4} ellipsizeMode="tail" style={[styles.textBody, { color: theme.colors.textMuted }]} testID={`plaza-text-body-${post.id}`}>{textCopy.body}</Text> : null}
        </View>
      )}
    </Pressable>
    {topicActivity ? <View style={[styles.topicActivity, { backgroundColor: theme.colors.accentSoft }]} accessibilityLabel="话题活动信息">
      <Text style={[styles.topicActivityLabel, { color: theme.colors.accent }]}>话题活动</Text>
      {topicActivity.endsAt ? <Text numberOfLines={1} style={[styles.topicActivityMeta, { color: theme.colors.textMuted }]}>截止 {formatServerDate(topicActivity.endsAt)}</Text> : null}
      {topicRewards ? <Text numberOfLines={1} style={[styles.topicActivityMeta, { color: theme.colors.textMuted }]}>奖励 {topicRewards}</Text> : null}
    </View> : null}
    {textCopy.title || pinLabel ? <Pressable
      accessibilityRole="button"
      accessibilityLabel={(pinLabel ? pinLabel + '，' : '') + '打开帖子：' + post.title}
      onPress={onPress}
      style={styles.titleRow}
      testID={`plaza-title-container-${post.id}`}
    >
      <Text numberOfLines={2} ellipsizeMode="tail" style={[styles.title, { color: theme.colors.text }]} testID={`plaza-text-title-${post.id}`}>
        {pinLabel ? <View testID={`plaza-pin-inline-${post.id}`} style={[styles.pinInline, { width: plazaPinInlineWidth(pinLabel, Boolean(textCopy.title)) }]}><View testID={`plaza-pin-outline-${post.id}`} style={[styles.pinOutline, { width: plazaPinPillWidth(pinLabel), borderColor: theme.colors.accent, backgroundColor: theme.colors.accentSoft }]}><Text testID={`plaza-pin-label-${post.id}`} style={[styles.pinLabel, { color: theme.colors.accent }]}>{pinLabel}</Text></View></View> : null}{textCopy.title}
      </Text>
    </Pressable> : null}
    <View style={styles.footer} testID={`plaza-author-action-row-${post.id}`}>
      {post.isFeatured ? <Text style={[styles.statusMark, { color: theme.colors.accent }]}>精华</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`查看${displayName}的个人主页`}
        disabled={!post.author.uid}
        onPress={() => {
          const route = profileRouteForUid(post.author.uid)
          if (route) router.push(route)
        }}
        testID={`plaza-author-${post.id}`}
        style={styles.author}
      >
        <Avatar uid={post.author.uid} label={displayName} size={18} uri={post.author.avatarUrl || post.author.profile?.avatarUrl || post.author.Profile?.avatarUrl} />
        <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.authorName, { color: theme.colors.textMuted }]}>{displayName}</Text>
      </Pressable>
      <View style={styles.likeArea}>
        <PostLikeButton liked={Boolean(post.likedByMe)} count={post.likeCount} pending={likePending} size={14} onPress={() => onLike?.()} />
      </View>
    </View>
  </View>
})

const styles = StyleSheet.create({
  card: { width: '100%', minWidth: 0, overflow: 'hidden' },
  postBody: { width: '100%' },
  imageFrame: { width: '100%', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  imageFallback: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  imageFallbackText: { fontSize: 11 },
  titleRow: { width: '100%', paddingHorizontal: 9, paddingTop: 9, paddingBottom: 5 },
  pinInline: { height: PLAZA_PIN_HEIGHT, alignItems: 'flex-start', justifyContent: 'center' },
  pinOutline: { height: PLAZA_PIN_HEIGHT, borderWidth: StyleSheet.hairlineWidth, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  pinLabel: { fontSize: PLAZA_PIN_FONT_SIZE, lineHeight: 11, fontWeight: '700', textAlign: 'center', includeFontPadding: false },
  topicActivity: { marginHorizontal: 8, marginTop: 7, paddingHorizontal: 8, paddingVertical: 6, gap: 2, borderRadius: 5 },
  topicActivityLabel: { fontSize: 11, lineHeight: 15, fontWeight: '700' },
  topicActivityMeta: { fontSize: 10, lineHeight: 14 },
  textContentArea: { width: '100%', paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  title: { width: '100%', minWidth: 0, fontSize: 14, lineHeight: 22, fontWeight: '600', textAlign: 'left' },
  textBody: { width: '100%', fontSize: 12, lineHeight: 18, fontWeight: '400', textAlign: 'center' },
  footer: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 3, paddingTop: 4, paddingBottom: 3 },
  author: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  authorName: { flex: 1, minWidth: 0, fontSize: 11, lineHeight: 16, includeFontPadding: false },
  statusMark: { flexShrink: 0, fontSize: 9, lineHeight: 16, fontWeight: '700', paddingHorizontal: 2 },
  likeArea: { flexShrink: 0, alignItems: 'center', justifyContent: 'flex-end' },
})
