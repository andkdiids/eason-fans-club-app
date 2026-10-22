import { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { CANTONESE_BEGINNER_COURSE } from '@/src/features/cantonese/content'
import { useLearningAudioProvider, isLocalCourseAudioAvailable } from '@/src/features/cantonese/audio/provider'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import type { SavedPhrase } from '@/src/features/cantonese/domain'
import { CantonesePage, Hairline, PageHeader, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled, LocalFixtureUnavailable } from '@/src/features/cantonese/components/LocalFixtureGate'

export default function SavedScreen() {
  if (!isLocalCantoneseFixtureEnabled()) return <LocalFixtureUnavailable />
  return <LocalSavedFixtureScreen />
}

function LocalSavedFixtureScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const audio = useLearningAudioProvider()
  const stopAudio = audio.stop
  const [items, setItems] = useState<SavedPhrase[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [audioMessage, setAudioMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!repository) { setLoading(false); return }
    setLoading(true)
    setLoadError(null)
    try {
      const saved = await repository.getSavedItems()
      setItems(saved.slice().sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)))
    } catch {
      setItems([])
      setLoadError('本地收藏暂时无法读取。')
    } finally {
      setLoading(false)
    }
  }, [repository])

  useFocusEffect(useCallback(() => {
    void load()
    return () => stopAudio()
  }, [stopAudio, load]))

  const itemById = new Map(CANTONESE_BEGINNER_COURSE.knowledgeItems.map((item) => [item.id, item]))

  const remove = async (id: string) => {
    if (!repository) return
    try {
      await repository.removePhrase(id)
      setItems((current) => current.filter((item) => item.knowledgeItemId !== id))
    } catch {
      setLoadError('移除收藏失败，请重试。')
    }
  }

  const play = async (audioId?: string) => {
    if (!audioId) {
      setAudioMessage('AUDIO ASSET REQUIRED · 课程真人录音尚未加入')
      return
    }
    const result = await audio.play(audioId)
    setAudioMessage(result === 'PLAYING' ? null : result === 'AUDIO_ASSET_REQUIRED' ? 'AUDIO ASSET REQUIRED · 课程真人录音尚未加入' : '音频暂时无法播放。')
  }

  return (
    <CantonesePage>
      <PageHeader title="收藏" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? <StatusLine>正在读取收藏…</StatusLine> : loadError ? <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.empty}><StatusLine tone="danger">{loadError}　点击重试</StatusLine></Pressable> : items.length ? items.map((saved, index) => {
          const item = itemById.get(saved.knowledgeItemId)
          if (!item) return null
          const available = Boolean(item.audioId && isLocalCourseAudioAvailable(item.audioId))
          return (
            <View key={saved.knowledgeItemId}>
              <View style={styles.row}>
                <View style={styles.phrase}>
                  <Text style={[styles.text, { color: theme.colors.text }]}>{item.text}</Text>
                  <Text selectable style={[styles.jyutping, { color: theme.colors.accent }]}>{item.jyutping}</Text>
                  <Text style={[styles.meaning, { color: theme.colors.textMuted }]}>{item.meaning}</Text>
                  <View style={styles.actions}>
                    {available ? <Pressable accessibilityRole="button" accessibilityLabel="播放收藏词句" onPress={() => void play(item.audioId)} style={styles.action}><Text style={{ color: theme.colors.text }}>▶　播放</Text></Pressable> : <StatusLine>真人录音待补</StatusLine>}
                    <Pressable accessibilityRole="button" accessibilityLabel="移除收藏" onPress={() => void remove(item.id)} style={styles.action}><Text style={{ color: theme.colors.textMuted }}>移除</Text></Pressable>
                  </View>
                </View>
              </View>
              {index < items.length - 1 ? <Hairline /> : null}
            </View>
          )
        }) : <View style={styles.empty}><StatusLine>收藏的词句会保存在这里。</StatusLine></View>}
        {audioMessage ? <View style={styles.audioMessage}><StatusLine tone="danger">{audioMessage}</StatusLine></View> : null}
        {audio.error ? <View style={styles.audioMessage}><StatusLine tone="danger">音频播放失败：{audio.error}</StatusLine></View> : null}
      </ScrollView>
    </CantonesePage>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 35 },
  row: { minHeight: 150, justifyContent: 'center', paddingVertical: 17 },
  phrase: { gap: 6 },
  text: { fontSize: 25, lineHeight: 33, fontWeight: '600' },
  jyutping: { fontSize: 17, lineHeight: 24 },
  meaning: { fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 19, marginTop: 7 },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  empty: { paddingVertical: 20 },
  audioMessage: { paddingTop: 10 },
})
