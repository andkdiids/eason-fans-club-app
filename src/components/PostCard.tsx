import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Avatar } from '@/src/components/Avatar'
import { formatServerDate } from '@/src/lib/date'
import { profileRouteForUid } from '@/src/lib/user-identity'
import type { PostSummary } from '@/src/types/post'
import { useAppTheme } from '@/src/theme'
import { useRouter } from 'expo-router'

type PostCardProps = {
  post: PostSummary
  onPress: () => void
}

function authorAvatar(post: PostSummary) {
  return post.author.avatarUrl || post.author.profile?.avatarUrl || post.author.Profile?.avatarUrl || null
}

export function PostCard({ post, onPress }: PostCardProps) {
  const theme = useAppTheme()
  const router = useRouter()
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, { backgroundColor: theme.colors.background, borderColor: theme.colors.border, opacity: pressed ? 0.78 : 1 }]}>
      <View style={styles.authorRow}>
        <Pressable disabled={!post.author.uid} onPress={(event) => { event.stopPropagation(); const route = profileRouteForUid(post.author.uid); if (route) router.push(route) }} style={styles.authorIdentity}>
          <Avatar uid={post.author.uid} label={post.author.nickname} size={20} uri={authorAvatar(post)} />
          <View style={styles.authorText}>
            <Text numberOfLines={1} style={[styles.author, { color: theme.colors.text }]}>{post.author.nickname}</Text>
            <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{formatServerDate(post.createdAt)}</Text>
          </View>
        </Pressable>
        <Text style={[styles.board, { color: theme.colors.textMuted }]}>{post.board.name}</Text>
      </View>
      {post.isPinned || post.isFeatured ? <View style={styles.statusRow}>{post.isPinned ? <Text style={[styles.status, { color: theme.colors.accent }]}>置顶</Text> : null}{post.isFeatured ? <Text style={[styles.status, { color: theme.colors.accent }]}>精华</Text> : null}</View> : null}
      <Text numberOfLines={2} style={[styles.title, { color: theme.colors.text }]}>{post.title}</Text>
      <Text numberOfLines={4} style={[styles.summary, { color: theme.colors.textMuted }]}>{post.contentPreview || post.content}</Text>
      <View style={styles.footer}>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>回复 {post.replyCount}</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>赞 {post.likeCount}</Text>
        {post.topics.slice(0, 2).map((topic) => <Text key={topic.id} style={[styles.topic, { color: theme.colors.textMuted }]}>#{topic.name}</Text>)}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  authorIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
  authorText: { flex: 1 },
  author: { fontSize: 12, fontWeight: '600' },
  board: { maxWidth: 100, fontSize: 11 },
  statusRow: { flexDirection: 'row', gap: 8, marginTop: 5 },
  status: { fontSize: 10, fontWeight: '700' },
  meta: { fontSize: 11 },
  title: { marginTop: 9, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  summary: { marginTop: 5, fontSize: 13, lineHeight: 19 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9, flexWrap: 'wrap' },
  topic: { fontSize: 10 },
})
