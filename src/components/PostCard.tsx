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
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: pressed ? 0.78 : 1 }]}>
      <View style={styles.authorRow}>
        <Pressable disabled={!post.author.uid} onPress={(event) => { event.stopPropagation(); const route = profileRouteForUid(post.author.uid); if (route) router.push(route) }} style={styles.authorIdentity}>
          <Avatar label={post.author.nickname} uri={authorAvatar(post)} />
          <View style={styles.authorText}>
            <Text numberOfLines={1} style={[styles.author, { color: theme.colors.text }]}>{post.author.nickname}</Text>
            <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{formatServerDate(post.createdAt)}</Text>
          </View>
        </Pressable>
        <Text style={[styles.board, { color: theme.colors.textMuted }]}>{post.board.name}</Text>
      </View>
      <Text numberOfLines={2} style={[styles.title, { color: theme.colors.text }]}>{post.title}</Text>
      <Text numberOfLines={4} style={[styles.summary, { color: theme.colors.textMuted }]}>{post.contentPreview || post.content}</Text>
      <View style={styles.footer}>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>回复 {post.replyCount}</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>赞 {post.likeCount}</Text>
        {post.topics.slice(0, 2).map((topic) => <Text key={topic.id} style={[styles.topic, { color: theme.colors.accent, backgroundColor: theme.colors.accentSoft }]}>#{topic.name}</Text>)}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginBottom: 12, padding: 16, borderWidth: 1, borderRadius: 2 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  authorIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  authorText: { flex: 1 },
  author: { fontSize: 14, fontWeight: '700' },
  board: { maxWidth: 100, fontSize: 12 },
  meta: { fontSize: 12 },
  title: { marginTop: 14, fontSize: 17, fontWeight: '700', lineHeight: 24 },
  summary: { marginTop: 7, fontSize: 14, lineHeight: 22 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, flexWrap: 'wrap' },
  topic: { paddingHorizontal: 6, paddingVertical: 3, fontSize: 11 },
})
