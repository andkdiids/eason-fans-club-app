import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { evaluateChoice, evaluateMatchPair, evaluateOrder } from '../engine'
import type { Course, LearningExercise } from '../domain'
import type { LearningAudioProvider } from '../audio/provider'
import { isLocalCourseAudioAvailable } from '../audio/provider'
import { ActionButton, StatusLine } from './ui'
import { useAppTheme } from '@/src/theme'

export type ExerciseResponse = {
  knowledgeItemIds?: string[]
  correct: boolean
  answer: string
  correctAnswer: string
  explanation?: string
}

type ExerciseRendererProps = {
  exercise: LearningExercise
  course: Course
  audio: LearningAudioProvider
  isSaved?: boolean
  onToggleSave?: (knowledgeItemId: string) => void
  onAnswer: (response: ExerciseResponse, advance?: boolean) => void
}

function ChoiceButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useAppTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.choice, { borderColor: theme.colors.border, backgroundColor: pressed ? theme.colors.accentSoft : theme.colors.surface }]}
    >
      <Text style={[styles.choiceText, { color: theme.colors.text }]}>{label}</Text>
    </Pressable>
  )
}

export function ExerciseRenderer({ exercise, course, audio, isSaved = false, onToggleSave, onAnswer }: ExerciseRendererProps) {
  const theme = useAppTheme()
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null)
  const [matchedIds, setMatchedIds] = useState<string[]>([])
  const [orderIds, setOrderIds] = useState<string[]>([])
  const [typedAnswer, setTypedAnswer] = useState('')
  const [audioMessage, setAudioMessage] = useState<string | null>(null)

  const knowledgeById = useMemo(() => new Map(course.knowledgeItems.map((item) => [item.id, item])), [course.knowledgeItems])

  const playAudio = async (audioId: string) => {
    setAudioMessage(null)
    const result = await audio.play(audioId)
    if (result === 'AUDIO_ASSET_REQUIRED') setAudioMessage('AUDIO ASSET REQUIRED · 课程真人录音尚未加入')
    if (result === 'PLAYBACK_FAILED') setAudioMessage('音频暂时无法播放，请稍后再试。')
  }

  if (exercise.type === 'INTRO') {
    const item = knowledgeById.get(exercise.knowledgeItemId)
    if (!item) return <StatusLine tone="danger">课程内容缺少词句数据。</StatusLine>
    return (
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={[styles.introText, { color: theme.colors.text }]}>{item.text}</Text>
        <Text selectable style={[styles.jyutping, { color: theme.colors.accent }]}>{item.jyutping}</Text>
        <Text style={[styles.meaning, { color: theme.colors.textMuted }]}>{item.meaning}</Text>
        <View style={styles.introActions}>
          {item.audioId && isLocalCourseAudioAvailable(item.audioId) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="播放粤语录音"
              onPress={() => void playAudio(item.audioId as string)}
              style={[styles.audioButton, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
            >
              <Text style={{ color: theme.colors.text, fontSize: 14 }}>▶　播放录音</Text>
            </Pressable>
          ) : <StatusLine>课程真人录音待补</StatusLine>}
          {onToggleSave ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isSaved ? '取消收藏词句' : '收藏词句'}
              accessibilityState={{ selected: isSaved }}
              onPress={() => onToggleSave(item.id)}
              style={styles.saveButton}
            >
              <Text style={{ color: theme.colors.accent, fontSize: 14, fontWeight: '700' }}>{isSaved ? '★ 已收藏' : '☆ 收藏'}</Text>
            </Pressable>
          ) : null}
        </View>
        {audioMessage ? <StatusLine tone="danger">{audioMessage}</StatusLine> : null}
        {audio.error ? <StatusLine tone="danger">音频播放失败：{audio.error}</StatusLine> : null}
        <ActionButton label="看过了，继续" onPress={() => onAnswer({ correct: true, answer: item.text, correctAnswer: item.text })} />
      </View>
    )
  }

  if (exercise.type === 'CHOICE') {
    return (
      <View style={styles.exerciseBody}>
        {exercise.choices.map((choice, index) => (
          <ChoiceButton
            key={choice.id}
            label={String.fromCharCode(65 + index) + '　' + choice.text}
            onPress={() => onAnswer(evaluateChoice(exercise, choice.id))}
          />
        ))}
      </View>
    )
  }

  if (exercise.type === 'LISTEN_CHOICE') {
    const available = isLocalCourseAudioAvailable(exercise.audioId)
    if (!available) return <StatusLine>本题需要课程真人录音，暂未开放。</StatusLine>
    return (
      <View style={styles.exerciseBody}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={audio.isPlaying ? '再次播放粤语录音' : '播放粤语录音'}
          onPress={() => void playAudio(exercise.audioId)}
          style={[styles.listenButton, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}
        >
          <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: '700' }}>{audio.isPlaying ? '↻　再次播放' : '▶　播放粤语'}</Text>
        </Pressable>
        {audioMessage ? <StatusLine tone="danger">{audioMessage}</StatusLine> : null}
        {audio.error ? <StatusLine tone="danger">音频播放失败：{audio.error}</StatusLine> : null}
        {exercise.choices.map((choice, index) => (
          <ChoiceButton
            key={choice.id}
            label={String.fromCharCode(65 + index) + '　' + choice.text}
            onPress={() => onAnswer(evaluateChoice(exercise, choice.id))}
          />
        ))}
      </View>
    )
  }

  if (exercise.type === 'MATCH') {
    const matched = new Set(matchedIds)
    const rightPairs = exercise.pairs.slice().reverse()
    const completePair = (rightId: string) => {
      if (!selectedLeft) return
      const response = evaluateMatchPair(exercise, selectedLeft, rightId)
      setSelectedLeft(null)
      if (!response.correct) {
        const pair = exercise.pairs.find((candidate) => candidate.id === selectedLeft)
        const knowledgeItemId = course.knowledgeItems.find((item) => item.text === pair?.left)?.id
        onAnswer({ ...response, knowledgeItemIds: knowledgeItemId ? [knowledgeItemId] : exercise.knowledgeItemIds }, false)
        return
      }
      const next = [...matchedIds, selectedLeft]
      setMatchedIds(next)
      if (next.length === exercise.pairs.length) {
        onAnswer({
          correct: true,
          answer: '全部配对完成',
          correctAnswer: exercise.pairs.map((pair) => pair.left + ' — ' + pair.right).join('；'),
          explanation: exercise.explanation,
        })
      }
    }
    return (
      <View style={styles.matchWrap}>
        <View style={styles.matchColumn}>
          {exercise.pairs.filter((pair) => !matched.has(pair.id)).map((pair) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selectedLeft === pair.id }}
              key={pair.id}
              onPress={() => setSelectedLeft(pair.id)}
              style={[styles.matchOption, { borderColor: selectedLeft === pair.id ? theme.colors.accent : theme.colors.border, backgroundColor: selectedLeft === pair.id ? theme.colors.accentSoft : theme.colors.surface }]}
            >
              <Text style={[styles.matchText, { color: theme.colors.text }]}>{pair.left}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.matchColumn}>
          {rightPairs.filter((pair) => !matched.has(pair.id)).map((pair) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'配对选项 ' + pair.right}
              key={pair.id}
              onPress={() => completePair(pair.id)}
              style={[styles.matchOption, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
            >
              <Text style={[styles.matchText, { color: theme.colors.text }]}>{pair.right}</Text>
            </Pressable>
          ))}
        </View>
        {matchedIds.length > 0 ? <StatusLine tone="success">✓ 已配对 {matchedIds.length} / {exercise.pairs.length}</StatusLine> : null}
      </View>
    )
  }

  if (exercise.type === 'ORDER') {
    const tokensById = new Map(exercise.tokens.map((token) => [token.id, token]))
    const remaining = exercise.tokens.filter((token) => !orderIds.includes(token.id))
    const response = evaluateOrder(exercise, orderIds)
    return (
      <View style={styles.exerciseBody}>
        <View style={[styles.orderAnswer, { borderBottomColor: theme.colors.border }]}>
          {orderIds.length === 0 ? <Text style={[styles.orderText, { color: theme.colors.textMuted }]}>点下面的词语组成句子</Text> : (
            <View style={styles.tokenRow}>{orderIds.map((id) => (
              <Pressable key={id} accessibilityRole="button" accessibilityLabel={'撤回 ' + (tokensById.get(id)?.text || '')} onPress={() => setOrderIds(orderIds.filter((candidate) => candidate !== id))} style={[styles.selectedToken, { borderColor: theme.colors.border }]}>
                <Text style={{ color: theme.colors.text }}>{tokensById.get(id)?.text}</Text>
              </Pressable>
            ))}</View>
          )}
        </View>
        <View style={styles.tokenRow}>
          {remaining.map((token) => (
            <Pressable key={token.id} accessibilityRole="button" onPress={() => setOrderIds([...orderIds, token.id])} style={[styles.token, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
              <Text style={{ color: theme.colors.text }}>{token.text}</Text>
            </Pressable>
          ))}
        </View>
        <ActionButton disabled={orderIds.length !== exercise.tokens.length} label="检查答案" onPress={() => onAnswer(response)} />
      </View>
    )
  }

  if (exercise.type === 'TYPE') {
    const normalized = typedAnswer.trim()
    const correct = exercise.acceptedAnswers.some((answer) => answer === normalized)
    return (
      <View style={styles.exerciseBody}>
        <TextInput
          accessibilityLabel="输入粤语答案"
          autoCorrect={false}
          onChangeText={setTypedAnswer}
          placeholder="输入答案"
          placeholderTextColor={theme.colors.textMuted}
          returnKeyType="done"
          style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
          value={typedAnswer}
        />
        <ActionButton disabled={!normalized} label="检查答案" onPress={() => onAnswer({ correct, answer: normalized, correctAnswer: exercise.correctAnswer, explanation: exercise.explanation })} />
      </View>
    )
  }

  return (
    <View style={styles.intro}>
      <Text accessibilityRole="header" style={[styles.introText, { color: theme.colors.text }]}>{exercise.modelText}</Text>
      <Text selectable style={[styles.jyutping, { color: theme.colors.accent }]}>{exercise.modelJyutping}</Text>
      <StatusLine>口语识别未实现；先跟读和熟悉粤拼。</StatusLine>
      <ActionButton label="看过了，继续" onPress={() => onAnswer({ correct: true, answer: '跟读准备', correctAnswer: exercise.modelText })} />
    </View>
  )
}

const styles = StyleSheet.create({
  intro: { gap: 15, paddingTop: 32 },
  introText: { fontSize: 38, lineHeight: 48, fontWeight: '600', textAlign: 'center' },
  jyutping: { fontSize: 23, lineHeight: 32, fontWeight: '500', textAlign: 'center' },
  meaning: { fontSize: 16, lineHeight: 25, textAlign: 'center', paddingHorizontal: 16 },
  introActions: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, flexWrap: 'wrap' },
  audioButton: { minHeight: 44, paddingHorizontal: 13, borderWidth: 1, borderRadius: 8, justifyContent: 'center' },
  saveButton: { minHeight: 44, minWidth: 72, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  exerciseBody: { gap: 11, paddingTop: 22 },
  choice: { minHeight: 54, borderWidth: 1, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 13, justifyContent: 'center' },
  choiceText: { fontSize: 16, lineHeight: 23 },
  listenButton: { minHeight: 70, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 10, marginBottom: 8 },
  matchWrap: { flexDirection: 'row', gap: 12, paddingTop: 24 },
  matchColumn: { flex: 1, gap: 10 },
  matchOption: { minHeight: 54, justifyContent: 'center', alignItems: 'center', borderRadius: 8, borderWidth: 1, paddingHorizontal: 6 },
  matchText: { fontSize: 16, textAlign: 'center' },
  orderAnswer: { minHeight: 82, borderBottomWidth: StyleSheet.hairlineWidth, justifyContent: 'center', marginBottom: 13, paddingVertical: 12 },
  orderText: { fontSize: 24, lineHeight: 34, minHeight: 34 },
  tokenRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, paddingVertical: 13 },
  token: { minHeight: 46, minWidth: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  selectedToken: { minHeight: 44, minWidth: 42, justifyContent: 'center', alignItems: 'center', alignSelf: 'flex-start', marginRight: 4, borderWidth: 1, borderRadius: 7, paddingHorizontal: 8 },
  input: { borderWidth: 1, minHeight: 50, borderRadius: 8, paddingHorizontal: 14, fontSize: 18 },
})
