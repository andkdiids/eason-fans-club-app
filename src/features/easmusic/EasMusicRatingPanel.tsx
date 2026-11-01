import { useCallback, useEffect, useState } from 'react'
import { Alert, Pressable, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { easMusicApi, type EasMusicRatingDetail } from '@/src/api/easmusic'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'

export function EasMusicRatingPanel({ target, targetId }: { target: 'song' | 'album'; targetId: string }) {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const [detail, setDetail] = useState<EasMusicRatingDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [score, setScore] = useState('8')
  const [content, setContent] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingReviewId, setPendingReviewId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setDetail(target === 'song' ? await easMusicApi.songRating(targetId) : await easMusicApi.albumRating(targetId))
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '评分与评价暂时无法加载，请稍后重试。'))
    } finally {
      setLoading(false)
    }
  }, [target, targetId])

  useEffect(() => { void load() }, [load])

  const submit = async () => {
    if (status !== 'authenticated') {
      Alert.alert('请先登录', '登录后即可评分或发表评价。', [
        { text: '取消' },
        { text: '登录', onPress: () => router.push('/(auth)/login' as never) },
      ])
      return
    }
    if (busy || !detail) return
    setBusy(true)
    setError(null)
    try {
      if (detail.myRating) {
        if (detail.myReview || !content.trim()) return
        await easMusicApi.ratingReview(target, targetId, content.trim())
      } else {
        const value = Number(score)
        if (!Number.isInteger(value) || value < 1 || value > 10) {
          setError('请选择 1 到 10 分。')
          return
        }
        await easMusicApi.rate(target, targetId, value, content.trim() || undefined)
      }
      setContent('')
      await load()
      Alert.alert('已提交', '你的内容已保存。')
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '提交未能完成，请稍后重试。'))
    } finally {
      setBusy(false)
    }
  }

  const toggleLike = async (reviewId: string) => {
    if (status !== 'authenticated') {
      Alert.alert('请先登录', '登录后即可喜欢评价。', [
        { text: '取消' },
        { text: '登录', onPress: () => router.push('/(auth)/login' as never) },
      ])
      return
    }
    if (pendingReviewId) return
    setPendingReviewId(reviewId)
    try {
      const result = await easMusicApi.likeRatingReview(reviewId)
      setDetail((current) => current ? {
        ...current,
        reviews: current.reviews.map((review) => review.id === reviewId
          ? { ...review, liked: result.liked, likeCount: result.likeCount }
          : review),
      } : current)
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '暂时无法更新喜欢状态，请稍后重试。'))
    } finally {
      setPendingReviewId(null)
    }
  }

  const deleteReview = (reviewId: string) => Alert.alert('删除这条评价？', '删除后可以重新发表评价，已提交的评分会保留。', [
    { text: '取消' },
    { text: '删除', style: 'destructive', onPress: async () => {
      setPendingReviewId(reviewId)
      try {
        await easMusicApi.deleteRatingReview(reviewId)
        await load()
      } catch (cause) {
        setError(getUserFacingErrorMessage(cause, '暂时无法删除，请稍后重试。'))
      } finally {
        setPendingReviewId(null)
      }
    } },
  ])

  const label = target === 'song' ? '歌曲' : '专辑'
  return <View style={{ marginTop: 14, gap: 10 }}>
    <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: '700' }}>评分与评价</Text>
    {loading && !detail ? <Text style={{ color: theme.colors.textMuted }}>正在读取评分</Text> : null}
    {error ? <Text accessibilityRole="alert" style={{ color: '#B42318' }}>{error}</Text> : null}
    {detail ? <>
      <Text style={{ color: theme.colors.textMuted }}>平均 {detail.stats.averageScore.toFixed(1)} · {detail.stats.ratingCount} 人评分 · {detail.stats.reviewCount} 条评价</Text>
      {detail.myRating ? <Text style={{ color: theme.colors.text }}>你的评分：{detail.myRating.score}/10（评分提交后不能修改）</Text> : null}
      {!detail.myRating ? <TextInput accessibilityLabel={`${label}评分`} keyboardType="number-pad" value={score} onChangeText={setScore} placeholder="1–10 分" placeholderTextColor={theme.colors.textMuted} style={{ minHeight: 44, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 7, paddingHorizontal: 12, color: theme.colors.text }} /> : null}
      {detail.myReview ? <Text style={{ color: theme.colors.textMuted }}>你已发表评价</Text> : <TextInput value={content} onChangeText={setContent} multiline placeholder={detail.myRating ? '写下你的评价' : '评价内容（可选）'} placeholderTextColor={theme.colors.textMuted} style={{ minHeight: 82, textAlignVertical: 'top', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 7, padding: 12, color: theme.colors.text }} />}
      {!detail.myReview ? <Pressable accessibilityRole="button" disabled={busy || (!detail.myRating && !score)} onPress={() => void submit()} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: theme.colors.accent, opacity: busy ? 0.65 : 1 }}><Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{busy ? '提交中…' : detail.myRating ? '发表评价' : `提交${label}评分`}</Text></Pressable> : null}
      {detail.reviews.map((review) => <View key={review.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
        <Text style={{ color: theme.colors.text, fontWeight: '700' }}>{review.user.name} · {review.score}/10</Text>
        <Text style={{ color: theme.colors.text, marginTop: 6 }}>{review.content}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 18, marginTop: 8 }}>
          {review.isOwn ? <Pressable accessibilityRole="button" disabled={pendingReviewId === review.id} onPress={() => deleteReview(review.id)}><Text style={{ color: '#B42318' }}>删除评价</Text></Pressable> : null}
          <Pressable accessibilityRole="button" disabled={pendingReviewId === review.id} onPress={() => void toggleLike(review.id)}><Text style={{ color: review.liked ? '#D1436B' : theme.colors.textMuted }}>{review.liked ? '♥' : '♡'} {review.likeCount}</Text></Pressable>
        </View>
      </View>)}
      {!detail.reviews.length ? <Text style={{ color: theme.colors.textMuted }}>还没有评价。</Text> : null}
    </> : null}
  </View>
}
