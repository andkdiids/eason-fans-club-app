import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { CantonesePage, PageHeader, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { CANTONESE_BEGINNER_COURSE } from '@/src/features/cantonese/content'
import { groupCantoneseLessonsByUnit } from '@/src/features/cantonese/course-units'
import { getCantoneseCourse, getCantoneseProgress } from '@/src/features/cantonese/api/course'
import { resolveCantoneseLessonAccess, type CantoneseCourseSnapshot, type CantoneseServerProgress, type CourseAccess } from '@/src/features/cantonese/server-course'
import { useAppTheme } from '@/src/theme'

const CANTONESE_FEATURE_NAME = '番茄酱牛腩面不吃辣'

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
      const next = await getCantoneseCourse()
      if (next.source !== 'LOCAL_BUNDLED_V2' && !next.approvedOnly) throw new Error('COURSE_CONTRACT_NOT_APPROVED_ONLY')
      const nextProgress = await getCantoneseProgress(user.id, next.source)
      if (!nextProgress) throw new Error('PROGRESS_CONTRACT_INVALID')
      setSnapshot(next)
      setProgress(nextProgress)
    } catch (cause) {
      setSnapshot(null)
      setError(courseLoadErrorText(cause))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [authStatus, user])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  const access = snapshot && progress ? resolveCantoneseLessonAccess(snapshot.lessons, progress) : {}
  const lessonUnits = snapshot ? groupCantoneseLessonsByUnit(snapshot.lessons) : []

  return (
    <CantonesePage>
      <PageHeader title={CANTONESE_FEATURE_NAME} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      >
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>从九声六调开始，一步一步学粤语。</Text>
        <View style={[styles.actions, { borderBottomColor: theme.colors.border }]}>
          <HomeAction label="发音基础" onPress={() => router.push({ pathname: '/cantonese/course/[courseId]', params: { courseId: CANTONESE_BEGINNER_COURSE.id } })} />
          <HomeAction label="复习" onPress={() => router.push('/cantonese/review')} />
          <HomeAction label="错题" onPress={() => router.push('/cantonese/mistakes')} />
          <HomeAction label="收藏" onPress={() => router.push('/cantonese/saved')} />
        </View>

        <View style={[styles.section, { borderBottomColor: theme.colors.border }]}>
          <SectionLabel>课程</SectionLabel>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`打开粤语入门课程：${CANTONESE_BEGINNER_COURSE.title}，6课，含基础发音`}
            onPress={() => router.push({ pathname: '/cantonese/course/[courseId]', params: { courseId: CANTONESE_BEGINNER_COURSE.id } })}
            style={({ pressed }) => [styles.legacyCourseRow, { borderBottomColor: theme.colors.border, opacity: pressed ? 0.65 : 1 }]}
          >
            <View style={[styles.number, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={[styles.numberText, { color: theme.colors.textMuted }]}>01</Text></View>
            <View style={styles.lessonInfo}>
              <Text style={[styles.lessonTitle, { color: theme.colors.text }]}>{CANTONESE_BEGINNER_COURSE.title}</Text>
              <Text style={[styles.lessonSubtitle, { color: theme.colors.textMuted }]}>{CANTONESE_BEGINNER_COURSE.subtitle} · 6课 · 含九声六调</Text>
            </View>
            <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
          </Pressable>
          <SectionLabel>生活粤语</SectionLabel>
          {loading ? <View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /><StatusLine>正在读取粤语课程…</StatusLine></View> : null}
          {!loading && error ? <View style={styles.state}><StatusLine tone="danger">{error}</StatusLine>{progress?.source === 'CACHE' ? <StatusLine>上次服务器同步：已完成 {progress.lessons.filter((item) => item.state === 'COMPLETED').length} 课；离线不会开放新课程。</StatusLine> : null}<Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>重试</Text></Pressable></View> : null}
          {!loading && !error && (!snapshot || snapshot.lessons.length === 0) ? (
            <View style={styles.state}>
              <Text style={[styles.stateTitle, { color: theme.colors.text }]}>课程内容准备中</Text>
              <StatusLine>正式课程开放后会自动显示在这里。</StatusLine>
            </View>
          ) : null}
          {!loading && !error && lessonUnits.map((unit) => <View key={unit.id} style={styles.unit}>
            <SectionLabel>{unit.title}</SectionLabel>
            {unit.lessons.map((lesson) => {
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
          </View>)}
        </View>

        {snapshot?.lessons.length ? <View style={styles.notice}>
          <Text style={[styles.noticeTitle, { color: theme.colors.text }]}>{snapshot.source === 'LOCAL_BUNDLED_V2' ? '本地课程 · LOCAL_ONLY' : '正式课程来自服务器'}</Text>
          <StatusLine>{snapshot.source === 'LOCAL_BUNDLED_V2' ? '当前使用随 Beta 安装包附带的粤语课程与本机进度，不会同步到服务器。' : '课程与学习进度由服务器提供。'}</StatusLine>
        </View> : null}

        {snapshot?.lessons.length && progress?.source === 'CACHE' ? <View style={styles.progressNotice}>
          <StatusLine>当前显示最近一次服务器同步的进度；重新联网后会自动刷新。</StatusLine>
        </View> : null}
      </ScrollView>
    </CantonesePage>
  )
}

function courseLoadErrorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return '登录状态已失效，请重新登录后重试。'
    if (error.status === 403) return '当前账号暂时不能读取正式课程。'
    if (error.status === 404) return '课程暂时不可用，请稍后刷新。'
    if (error.status === 429) return '请求太频繁，请稍后重试。'
    if (error.status >= 500) return '服务器暂时无法读取正式课程，请稍后重试。'
    if (error.status === 0) return '网络暂时不可用，请检查连接后重试。'
  }
  return '课程数据暂时无法读取，请稍后重试。'
}

function accessLabel(access: CourseAccess) {
  switch (access) {
    case 'NOT_RELEASED': return '暂未开放'
    case 'LOCKED': return '完成前置课程后开放'
    case 'COMPLETED': return '已完成 · 可重温'
    default: return '可以开始'
  }
}

function HomeAction({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, { opacity: pressed ? 0.65 : 1 }]}>
    <Text style={{ color: theme.colors.accent, fontWeight: '600' }}>{label}　›</Text>
  </Pressable>
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 36, flexGrow: 1 },
  subtitle: { fontSize: 14, lineHeight: 22, marginBottom: 26 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 11, marginTop: -12, marginBottom: 22 },
  action: { minHeight: 44, justifyContent: 'center' },
  section: { paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  loading: { minHeight: 92, justifyContent: 'center', alignItems: 'center', gap: 10 },
  state: { minHeight: 110, justifyContent: 'center', gap: 10 },
  stateTitle: { fontSize: 17, fontWeight: '700' },
  retry: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  lessonRow: { minHeight: 82, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12 },
  legacyCourseRow: { minHeight: 76, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 10, marginBottom: 13 },
  unit: { marginBottom: 14 },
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
