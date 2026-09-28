import { useEffect, useState } from 'react'
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { ExerciseResponse } from './ExerciseRenderer'
import { useAppTheme } from '@/src/theme'

export type FeedbackState = {
  response: ExerciseResponse
  advance: boolean
}

export function FeedbackSheet({ feedback, onContinue }: { feedback: FeedbackState | null; onContinue: () => void }) {
  const theme = useAppTheme()
  const insets = useSafeAreaInsets()
  const [translateY] = useState(() => new Animated.Value(20))
  const visible = feedback !== null

  useEffect(() => {
    if (visible) {
      translateY.setValue(20)
      Animated.timing(translateY, { toValue: 0, duration: 190, useNativeDriver: true }).start()
    }
  }, [translateY, visible])

  if (!feedback) return null
  const { response } = feedback
  const symbol = response.correct ? '✓' : '×'
  const title = response.correct ? '答对了' : '再记一遍'
  const tone = response.correct ? theme.colors.success : theme.colors.danger

  return (
    <Modal transparent animationType="fade" onRequestClose={onContinue} statusBarTranslucent>
      <View accessibilityViewIsModal style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭答题反馈" onPress={onContinue} style={StyleSheet.absoluteFill} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY }], backgroundColor: theme.colors.surface, borderColor: theme.colors.border, paddingBottom: Math.max(insets.bottom, 18) }]}>
          <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
          <Text accessibilityRole="header" style={[styles.title, { color: tone }]}>{symbol}　{title}</Text>
          {!response.correct ? <Text style={[styles.detail, { color: theme.colors.textMuted }]}>你的答案：{response.answer || '未完成'}</Text> : null}
          <Text style={[styles.detail, { color: theme.colors.text }]}>正确答案：{response.correctAnswer || '继续熟悉这句表达'}</Text>
          {response.explanation ? <Text style={[styles.explanation, { color: theme.colors.textMuted }]}>{response.explanation}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="继续" onPress={onContinue} style={({ pressed }) => [styles.button, { backgroundColor: theme.colors.text, opacity: pressed ? 0.78 : 1 }]}>
            <Text style={[styles.buttonText, { color: theme.colors.background }]}>继续</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.24)' },
  sheet: { paddingHorizontal: 22, paddingTop: 10, borderTopLeftRadius: 14, borderTopRightRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderBottomWidth: 0, gap: 10 },
  handle: { width: 34, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 5 },
  title: { fontSize: 20, fontWeight: '700', marginTop: 5 },
  detail: { fontSize: 16, lineHeight: 24 },
  explanation: { fontSize: 14, lineHeight: 21, marginTop: 2 },
  button: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 8, marginTop: 10 },
  buttonText: { fontSize: 16, fontWeight: '700' },
})
