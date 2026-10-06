import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { CantonesePage, PageHeader, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { getCantoneseCourse, getCantoneseProgress } from '@/src/features/cantonese/api/course'
import { resolveCantoneseLessonAccess, type CantoneseCourseSnapshot, type CantoneseServerProgress, type CourseAccess } from '@/src/features/cantonese/server-course'
import { useAppTheme } from '@/src/theme'

const COURSE_NAME = '番茄酱牛腩面不吃辣'

export default function CantoneseHomeScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus, user } = useAuth()
  const [snapshot, setSnapshot] = useState<CantoneseCourseSnapshot | null>(null)
  const [progress, setProgress] = useState<CantoneseServerProgress | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (pull = false) => {
    if (authStatus === 'booting' || authStatus === 'restoring') {
      setLoading(true)
      return
    }
    if (authStatus !== 'authenticated') {
      setSnapshot(null)
      setProgress(null)
      setLoading(false)
      setError(authStatus === 'network-error' ? '登录状态暂时无法恢复，请检查网络后重试。' : '登录后即可读取正式课程。')
      return
    }
    if (pull) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      if (!user?.id) throw new ApiError(401, 'UNAUTHENTICATED', '登录后即可读取正式课程')
      const [courseResult, progressResult] = await Promise.allSettled([getCantoneseCourse(), getCantoneseProgress(user.id)])
      const nextProgress = progressResult.status === 'fulfilled' && progressResult.value.contractValid ? progressResult.value : null
      setProgress(nextProgress)
      if (courseResult.status === 'rejected') throw courseResult.reason
      if (progressResult.status === 'rejected') throw progressResult.reason
      const next = courseResult.value
      if (!next.approvedOnly) throw new Error('COURSE_CONTRACT_NOT_APPROVED_ONLY')
      if (!nextProgress) throw new Error('PROGRESS_CONTRACT_INVALID')
      setSnapshot(next)
      setProgress(nextProgress)
    } catch (cause) {
      setSnapshot(null)
      setError(cause instanceof ApiError && cause.status === 401
        ? '登录状态已失效，请重新登录后重试。'
        : '当前无法加载正式课程，请检查网络后重试。')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [authStatus, user])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  const access = snapshot && progress ? resolveCantoneseLessonAccess(snapshot.lessons, progress) : {}

  return (
    <CantonesePage>
      <PageHeader title={COURSE_NAME} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      >
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>从九声六调开始，一步一步学粤语。</Text>

        <View style={[styles.section, { borderBottomColor: theme.colors.border }]}>
          <SectionLabel>课程</SectionLabel>
          {loading ? <View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /><StatusLine>正在读取正式课程…</StatusLine></View> : null}
          {!loading && error ? <View style={styles.state}><StatusLine tone="danger">{error}</StatusLine>{progress?.source === 'CACHE' ? <StatusLine>上次服务器同步：已完成 {progress.lessons.filter((item) => item.state === 'COMPLETED').length} 课；离线不会开放新课程。</StatusLine> : null}<Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>重试</Text></Pressable></View> : null}
          {!loading && !error && (!snapshot || snapshot.lessons.length === 0) ? (
            <View style={styles.state}>
              <Text style={[styles.stateTitle, { color: theme.colors.text }]}>课程内容准备中</Text>
              <StatusLine>正式课程开放后会自动显示在这里。</StatusLine>
            </View>
          ) : null}
          {!loading && !error && snapshot?.lessons.map((lesson) => {
            const lessonAccess = access[lesson.id] ?? 'NOT_RELEASED'
            const lessonProgress = progress?.lessons.find((item) => item.lessonId === lesson.id)
            const enabled = lessonAccess === 'AVAILABLE' || lessonAccess === 'COMPLETED'
            return (
              <Pressable
                key={lesson.id}
                accessibilityRole="button"
                accessibilityState={{ disabled: !enabled }}
                disabled={!enabled}
                onPress={() => router.push({ pathname: '/cantonese/server-lesson/[lessonId]', params: { lessonId: lesson.id } })}
                style={({ pressed }) => [styles.lessonRow, { borderBottomColor: theme.colors.border, opacity: !enabled ? 0.55 : pressed ? 0.65 : 1 }]}
              >
                <View style={[styles.number, { backgroundColor: theme.colors.surfaceMuted }]}>
                  <Text style={[styles.numberText, { color: theme.colors.textMuted }]}>{String(lesson.lessonNumber).padStart(2, '0')}</Text>
                </View>
                <View style={styles.lessonInfo}>
                  <Text style={[styles.lessonTitle, { color: theme.colors.text }]}>{lesson.title}</Text>
                  {lesson.subtitle ? <Text style={[styles.lessonSubtitle, { color: theme.colors.textMuted }]}>{lesson.subtitle}</Text> : null}
                  <StatusLine>{lessonProgress?.startedAt && lessonAccess === 'AVAILABLE' ? '继续学习' : accessLabel(lessonAccess)}</StatusLine>
                </View>
                {enabled ? <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text> : null}
              </Pressable>
            )
          })}
        </View>

        {snapshot?.lessons.length ? <View style={styles.notice}>
          <Text style={[styles.noticeTitle, { color: theme.colors.text }]}>正式课程来自服务器</Text>
          <StatusLine>只显示已审核发布的课程内容；本机候选教材不会作为正式课程回退展示。</StatusLine>
        </View> : null}

        {snapshot?.lessons.length && progress?.source === 'CACHE' ? <View style={styles.progressNotice}>
          <StatusLine>当前显示最近一次服务器同步的进度；重新联网后会自动刷新。</StatusLine>
        </View> : null}
      </ScrollView>
    </CantonesePage>
  )
}

function accessLabel(access: CourseAccess) {
  switch (access) {
    case 'NOT_RELEASED': return '暂未开放'
    case 'LOCKED': return '完成前置课程后开放'
    case 'COMPLETED': return '已完成 · 可重温'
    default: return '可以开始'
  }
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 36, flexGrow: 1 },
  subtitle: { fontSize: 14, lineHeight: 22, marginBottom: 26 },
  section: { paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  loading: { minHeight: 92, justifyContent: 'center', alignItems: 'center', gap: 10 },
  state: { minHeight: 110, justifyContent: 'center', gap: 10 },
  stateTitle: { fontSize: 17, fontWeight: '700' },
  retry: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  lessonRow: { minHeight: 82, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12 },
  number: { height: 37, width: 37, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: 12, fontWeight: '700' },
  lessonInfo: { flex: 1, gap: 4 },
  lessonTitle: { fontSize: 16, fontWeight: '700' },
  lessonSubtitle: { fontSize: 12 },
  chevron: { fontSize: 25 },
  notice: { gap: 5, marginTop: 22 },
  noticeTitle: { fontSize: 13, fontWeight: '700' },
  progressNotice: { marginTop: 14 },
})
