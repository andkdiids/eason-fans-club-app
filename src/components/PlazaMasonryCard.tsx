import { memo, useEffect, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Avatar } from '@/src/components/Avatar'
import { PostLikeButton } from '@/src/components/PostLikeButton'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { isGeneratedTextCardMedia, plazaPostImageAspectRatio, plazaTextContentAreaHeight } from '@/src/lib/plaza-card-layout'
import { profileRouteForUid } from '@/src/lib/user-identity'
import type { PostSummary } from '@/src/types/post'
import { useAppTheme } from '@/src/theme'

/** Extra display fields already returned by the discovery API; this does not change its contract. */
export type PlazaDisplayPost = PostSummary & {
  contentImages?: string[]
  cover?: { url: string; width?: number | null; height?: number | null } | null
  media?: { id: string; type?: string; url: string; thumbnail?: string | null; width?: number | null; height?: number | null; sortOrder?: number }[]
  sticker?: { url: string; type?: string } | null
}

export function plazaPostCover(post: PlazaDisplayPost) {
  return post.cover?.url
    || post.contentImages?.[0]
    || post.media?.find((media) => media.type === 'image')?.thumbnail
    || post.media?.find((media) => media.type === 'image')?.url
    || post.sticker?.url
    || post.stickerUrl
    || null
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
  const [imageFailed, setImageFailed] = useState(false)
  const rawCover = plazaPostCover(post)
  const imageUri = resolveMediaUrl(rawCover)
  const hasMedia = Boolean(imageUri)
  const generatedTextCard = hasMedia && (
    isGeneratedTextCardMedia(post.cover || {})
    || Boolean(post.media?.some((media) => media.type === 'image' && isGeneratedTextCardMedia(media)))
    || isGeneratedTextCardMedia({ url: rawCover })
  )
  const displayName = post.author.displayName?.trim() || post.author.nickname
  const ratio = plazaPostImageAspectRatio(post)
  const textAreaHeight = plazaTextContentAreaHeight(columnWidth)

  useEffect(() => {
    setImageFailed(false)
  }, [post.id, rawCover])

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
          <Image
            accessibilityLabel="帖子图片"
            source={{ uri: imageUri as string }}
            resizeMode="cover"
            onError={() => setImageFailed(true)}
            style={styles.image}
          />
        </View>
      ) : (
        <View testID="plaza-text-content-area" style={[styles.textContentArea, { height: textAreaHeight, backgroundColor: theme.colors.surfaceMuted }]}>
          <Text numberOfLines={3} ellipsizeMode="tail" style={[styles.legacyTextTitle, { color: theme.colors.text }]}>{post.title}</Text>
        </View>
      )}
      {hasMedia && !generatedTextCard ? <View style={styles.imageCopy}>
        {post.board?.name ? <Text numberOfLines={1} style={[styles.board, { color: theme.colors.textMuted }]}>{post.board.name}</Text> : null}
        <Text numberOfLines={2} ellipsizeMode="tail" style={[styles.title, { color: theme.colors.text }]}>{post.title}</Text>
      </View> : null}
    </Pressable>
    <View style={styles.footer}>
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
        <Avatar label={displayName} size={18} uri={post.author.avatarUrl || post.author.profile?.avatarUrl || post.author.Profile?.avatarUrl} />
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
  imageCopy: { paddingHorizontal: 9, paddingTop: 8 },
  textContentArea: { width: '100%', paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  board: { fontSize: 10, lineHeight: 14, marginBottom: 4 },
  title: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  legacyTextTitle: { width: '100%', fontSize: 20, lineHeight: 27, fontWeight: '600', textAlign: 'center' },
  footer: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 3, paddingTop: 4, paddingBottom: 3 },
  author: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  authorName: { flex: 1, minWidth: 0, fontSize: 11, lineHeight: 16, includeFontPadding: false },
  likeArea: { flexShrink: 0, alignItems: 'center', justifyContent: 'flex-end' },
})
