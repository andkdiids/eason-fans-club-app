import { useCallback, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { CantonesePage, PageHeader, ProgressTrack, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { LocalSpeakingPractice } from '@/src/features/cantonese/components/LocalSpeakingPractice'
import { useLearningAudioProvider } from '@/src/features/cantonese/audio/provider'
import { getCantoneseCourse } from '@/src/features/cantonese/api/course'
import { getQuestionOptions, isPlayableServerAudio, resolveCantoneseLessonAccess, type CantoneseCourseSnapshot, type CantoneseLesson, type CantoneseLessonContent, type CantoneseLessonQuestion } from '@/src/features/cantonese/server-course'
import { useAppTheme } from '@/src/theme'

type RunnerItem = { kind: 'CONTENT'; id: string; content: CantoneseLessonContent } | { kind: 'QUESTION'; id: string; question: CantoneseLessonQuestion }

export default function ServerLessonScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>()
  const { status: authStatus, user } = useAuth()
  const audio = useLearningAudioProvider()
  const stopAudio = audio.stop
  const playAudio = audio.play
  const userPlaybackStop = useRef<() => void>(() => undefined)
  const [snapshot, setSnapshot] = useState<CantoneseCourseSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [audioError, setAudioError] = useState<string | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const load = useCallback(async (pull = false) => {
    if (authStatus === 'booting' || authStatus === 'restoring') {
      setLoading(true)
      return
    }
    if (authStatus !== 'authenticated') {
      setSnapshot(null)
      setLoading(false)
      setError(authStatus === 'network-error' ? '登录状态暂时无法恢复，请检查网络后重试。' : '登录后即可读取正式课程。')
      return
    }
    if (pull) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const next = await getCantoneseCourse()
      if (!next.approvedOnly) throw new Error('COURSE_CONTRACT_NOT_APPROVED_ONLY')
      setSnapshot(next)
      setCurrentIndex(0)
      setSelectedIds([])
      setAudioError(null)
    } catch (cause) {
      setSnapshot(null)
      setError(cause instanceof ApiError && cause.status === 401 ? '登录状态已失效，请重新登录后重试。' : '当前无法加载正式课程，请重试。')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [authStatus])

  useFocusEffect(useCallback(() => {
    void load()
    return () => {
      userPlaybackStop.current()
      stopAudio()
    }
  }, [stopAudio, load]))

  const lesson = snapshot?.lessons.find((item) => item.id === lessonId) ?? null
  const access = snapshot && lesson ? resolveCantoneseLessonAccess(snapshot.lessons, null)[lesson.id] : null
  const sequence = useMemo<RunnerItem[]>(() => lesson ? [
    ...lesson.content.map((content) => ({ kind: 'CONTENT' as const, id: content.id, content })),
    ...lesson.questions.map((question) => ({ kind: 'QUESTION' as const, id: question.id, question })),
  ] : [], [lesson])
  const current = sequence[currentIndex] ?? null

  const playReference = async (audioId: string, lessonAudio: LessonAudioStatus) => {
    if (!isPlayableServerAudio(audioId, lessonAudio.audio)) return
    userPlaybackStop.current()
    stopAudio()
    const result = await playAudio(audioId, { approvedReadyServerAsset: true })
    setAudioError(result === 'PLAYING' ? null : '标准音频暂时无法播放，请刷新后重试。')
  }

  if (loading) {
    return <CantonesePage><PageHeader title="粤语课程" onBack={() => router.back()} /><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><StatusLine>正在读取正式课程…</StatusLine></View></CantonesePage>
  }

  if (error) {
    return <CantonesePage><PageHeader title="粤语课程" onBack={() => router.back()} /><View style={styles.center}><StatusLine tone="danger">{error}</StatusLine><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>重试</Text></Pressable></View></CantonesePage>
  }

  if (!lesson || !snapshot?.approvedOnly || access === 'NOT_RELEASED' || access === null) {
    return <CantonesePage><PageHeader title="粤语课程" onBack={() => router.back()} /><View style={styles.center}><Text style={[styles.heading, { color: theme.colors.text }]}>暂未开放</Text><StatusLine>课程正式内容准备好后会自动显示。</StatusLine><Pressable accessibilityRole="button" onPress={() => void load(true)} style={styles.retry}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>刷新课程</Text></Pressable></View></CantonesePage>
  }

  if (access === 'LOCKED') {
    return <CantonesePage><PageHeader title={lesson.title} onBack={() => router.back()} /><View style={styles.center}><StatusLine>完成前置课程后解锁。</StatusLine></View></CantonesePage>
  }

  if (!sequence.length) {
    return <CantonesePage><PageHeader title={lesson.title} onBack={() => router.back()} /><View style={styles.center}><Text style={[styles.heading, { color: theme.colors.text }]}>课程内容准备中</Text><StatusLine>目前没有可显示的已审核教学内容。</StatusLine></View></CantonesePage>
  }

  return (
    <CantonesePage>
      <PageHeader title={`Lesson ${String(lesson.lessonNumber).padStart(2, '0')}`} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      >
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>{lesson.title}</Text>
        {lesson.description ? <Text style={[styles.description, { color: theme.colors.textMuted }]}>{lesson.description}</Text> : null}
        <View style={styles.progress}>
          <ProgressTrack value={currentIndex + 1} total={sequence.length} />
          <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{currentIndex + 1} / {sequence.length}</Text>
        </View>

        {current?.kind === 'CONTENT' ? <ContentStep
          content={current.content}
          lesson={lesson}
          userId={user?.id ?? ''}
          onPlay={(id) => void playReference(id, lesson)}
          onRegisterUserPlayback={(stopper) => { userPlaybackStop.current = stopper }}
          onBeforeUserPlayback={() => { audio.stop() }}
          onBeforeRecording={() => { audio.stop() }}
        /> : null}
        {current?.kind === 'QUESTION' ? <QuestionStep
          question={current.question}
          lesson={lesson}
          speakingContent={lesson.content.find((item) => item.id === current.question.speakingReferenceId) ?? null}
          selectedIds={selectedIds}
          setSelectedIds={setSelectedIds}
          userId={user?.id ?? ''}
          onPlay={(id) => void playReference(id, lesson)}
          onRegisterUserPlayback={(stopper) => { userPlaybackStop.current = stopper }}
          onBeforeUserPlayback={() => { audio.stop() }}
          onBeforeRecording={() => { audio.stop() }}
        /> : null}
        {audioError || audio.error ? <StatusLine tone="danger">{audioError || '标准音频暂时无法播放，请重试。'}</StatusLine> : null}

        <View style={styles.navigation}>
          <Pressable accessibilityRole="button" disabled={currentIndex === 0} onPress={() => { setCurrentIndex((index) => Math.max(0, index - 1)); setSelectedIds([]); userPlaybackStop.current(); audio.stop() }} style={[styles.navButton, { borderColor: theme.colors.border, opacity: currentIndex === 0 ? 0.4 : 1 }]}>
            <Text style={{ color: theme.colors.text }}>上一步</Text>
          </Pressable>
          {currentIndex < sequence.length - 1 ? <Pressable accessibilityRole="button" onPress={() => { setCurrentIndex((index) => Math.min(sequence.length - 1, index + 1)); setSelectedIds([]); userPlaybackStop.current(); audio.stop() }} style={[styles.navButton, { backgroundColor: theme.colors.text, borderColor: theme.colors.text }]}>
            <Text style={{ color: theme.colors.background, fontWeight: '700' }}>下一步</Text>
          </Pressable> : <StatusLine>已浏览本课内容。服务端暂未提供课程进度保存，因此不会标记为已完成。</StatusLine>}
        </View>
      </ScrollView>
    </CantonesePage>
  )
}

type LessonAudioStatus = Pick<CantoneseLesson, 'audio'>

function ContentStep({ content, lesson, userId, onPlay, onRegisterUserPlayback, onBeforeUserPlayback, onBeforeRecording }: {
  content: CantoneseLessonContent
  lesson: LessonAudioStatus
  userId: string
  onPlay: (audioId: string) => void
  onRegisterUserPlayback: (stopper: () => void) => void
  onBeforeUserPlayback: () => void
  onBeforeRecording: () => void
}) {
  const theme = useAppTheme()
  const standardAudioReady = isPlayableServerAudio(content.audioId, lesson.audio)
  return (
    <View style={styles.card}>
      <SectionLabel>{content.section ?? content.stageId ?? content.contentType ?? '学习内容'}</SectionLabel>
      {content.title ? <Text style={[styles.itemTitle, { color: theme.colors.text }]}>{content.title}</Text> : null}
      {content.displayText ? <Text style={[styles.displayText, { color: theme.colors.text }]}>{content.displayText}</Text> : content.body ? <Text style={[styles.body, { color: theme.colors.text }]}>{content.body}</Text> : <StatusLine>此条内容暂时没有可显示的文本。</StatusLine>}
      {content.jyutping ? <Text style={[styles.jyutping, { color: theme.colors.textMuted }]}>{content.jyutping}</Text> : null}
      {content.translation ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>{content.translation}</Text> : null}
      {content.explanation ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>{content.explanation}</Text> : null}
      {content.usageNote ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>{content.usageNote}</Text> : null}
      {standardAudioReady && content.audioId ? <Pressable accessibilityRole="button" onPress={() => onPlay(content.audioId!)} style={[styles.audioButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text, fontWeight: '600' }}>▶　播放标准音</Text></Pressable> : content.requiresAudio || content.requiresSpeaking ? <StatusLine>标准音频尚未开放</StatusLine> : null}
      {content.requiresSpeaking ? standardAudioReady && content.displayText && userId ? <LocalSpeakingPractice
        userId={userId}
        contentId={content.id}
        onBeforeRecording={onBeforeRecording}
        onBeforeUserPlayback={onBeforeUserPlayback}
        registerStopPlayback={onRegisterUserPlayback}
      /> : <StatusLine>标准音频准备好后可开始本地跟读。</StatusLine> : null}
    </View>
  )
}

function QuestionStep({ question, lesson, speakingContent, selectedIds, setSelectedIds, userId, onPlay, onRegisterUserPlayback, onBeforeUserPlayback, onBeforeRecording }: {
  question: CantoneseLessonQuestion
  lesson: LessonAudioStatus
  speakingContent: CantoneseLessonContent | null
  selectedIds: string[]
  setSelectedIds: (ids: string[]) => void
  userId: string
  onPlay: (audioId: string) => void
  onRegisterUserPlayback: (stopper: () => void) => void
  onBeforeUserPlayback: () => void
  onBeforeRecording: () => void
}) {
  const theme = useAppTheme()
  const options = getQuestionOptions(question.options)
  const listeningReady = isPlayableServerAudio(question.audioId, lesson.audio)
  const choices = question.type === 'TRUE_FALSE' && options.length === 0
    ? [{ id: 'true', label: '正確' }, { id: 'false', label: '錯誤' }]
    : options

  return (
    <View style={styles.card}>
      <SectionLabel>{question.type === 'UNKNOWN' ? '暂不支持的题型' : question.type === 'SPEAKING' ? '跟读练习 · 不评分' : question.type}</SectionLabel>
      <Text style={[styles.displayText, { color: theme.colors.text }]}>{question.prompt}</Text>
      {question.type === 'UNKNOWN' ? <StatusLine>此题型暂不支持，课程其他内容仍可继续。</StatusLine> : null}
      {question.type === 'LISTENING' && !listeningReady ? <StatusLine>标准音频准备中，此题暂不可用。</StatusLine> : null}
      {question.type === 'LISTENING' && listeningReady && question.audioId ? <Pressable accessibilityRole="button" onPress={() => onPlay(question.audioId!)} style={[styles.audioButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text, fontWeight: '600' }}>▶　播放标准音</Text></Pressable> : null}
      {question.type === 'SPEAKING' ? <StatusLine>此题不评分，只做本地录音和自我对比。</StatusLine> : null}
      {question.type === 'SPEAKING' && speakingContent && userId && isPlayableServerAudio(speakingContent.audioId, lesson.audio) && speakingContent.displayText ? <LocalSpeakingPractice
        userId={userId}
        contentId={speakingContent.id}
        onBeforeRecording={onBeforeRecording}
        onBeforeUserPlayback={onBeforeUserPlayback}
        registerStopPlayback={onRegisterUserPlayback}
      /> : question.type === 'SPEAKING' ? <StatusLine>标准音频准备好后可开始本地跟读。</StatusLine> : null}
      {question.type !== 'SPEAKING' && question.type !== 'UNKNOWN' && (question.type !== 'LISTENING' || listeningReady) ? choices.map((option) => {
        const selected = selectedIds.includes(option.id)
        return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => {
          if (question.type === 'MULTI_SELECT') setSelectedIds(selected ? selectedIds.filter((id) => id !== option.id) : [...selectedIds, option.id])
          else setSelectedIds([option.id])
        }} style={[styles.option, { borderColor: selected ? theme.colors.accent : theme.colors.border, backgroundColor: theme.colors.surface }]}>
          <Text style={{ color: theme.colors.text }}>{selected ? '✓　' : ''}{option.label}</Text>
        </Pressable>
      }) : null}
      {question.explanation ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>{question.explanation}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 13, padding: 25 },
  retry: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 6 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36, flexGrow: 1, gap: 14 },
  heading: { fontSize: 23, lineHeight: 32, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 22 },
  progress: { gap: 7, marginTop: 4 },
  counter: { textAlign: 'right', fontSize: 12 },
  card: { gap: 11, paddingVertical: 10 },
  itemTitle: { fontSize: 18, lineHeight: 25, fontWeight: '700' },
  displayText: { fontSize: 20, lineHeight: 30, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 25 },
  jyutping: { fontSize: 16, lineHeight: 23 },
  note: { fontSize: 13, lineHeight: 20 },
  audioButton: { minHeight: 46, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, justifyContent: 'center', paddingHorizontal: 13 },
  option: { minHeight: 45, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, justifyContent: 'center', paddingHorizontal: 13 },
  navigation: { marginTop: 'auto', paddingTop: 20, flexDirection: 'row', alignItems: 'center', gap: 9 },
  navButton: { flex: 1, minHeight: 46, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
})
