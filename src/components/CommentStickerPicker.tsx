import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { apiClient } from '@/src/api/client'
import { stickersApi, type OwnedStickerPicker, type StickerPreview } from '@/src/api/stickers'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'

const FALLBACK_EMOJIS = ['😀','😂','🥰','😍','😭','🤔','😎','🙈','👍','👏','🙏','❤️','🎉','✨','🥺','😅','😢','😡','🤩','😘','🤣','😇','💙','🫶','🌹','🎵','😴','🤝']

export function CommentStickerPicker({ onEmoji, onSticker, onClose, stickerDisabled, stickerDisabledReason, initialMode = 'emoji' }: {
  onEmoji: (emoji: string) => void
  onSticker: (sticker: StickerPreview) => void
  onClose: () => void
  stickerDisabled: boolean
  stickerDisabledReason?: string
  initialMode?: 'emoji' | 'stickers'
}) {
  const theme = useAppTheme()
  const [data, setData] = useState<OwnedStickerPicker | null>(null)
  const [mode, setMode] = useState(initialMode)
  const [packId, setPackId] = useState('')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    const generation = apiClient.getSessionGeneration()
    setFailed(false)
    setData(null)
    void stickersApi.picker().then((result) => {
      if (!active || generation !== apiClient.getSessionGeneration()) return
      setData(result)
      setPackId(current => result.packs.some(pack => pack.id === current) ? current : result.packs[0]?.id || '')
    }).catch(() => {
      if (active && generation === apiClient.getSessionGeneration()) setFailed(true)
    })
    return () => { active = false }
  }, [attempt])
  const emojis = data?.systemEmojis.length ? data.systemEmojis : FALLBACK_EMOJIS
  const stickers = data?.stickersByPack[packId] ?? []
  return <View testID="post-comment-sticker-picker" style={[styles.panel, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
    <View style={styles.tabs}>
      {(['emoji', 'stickers'] as const).map(tab => <Pressable key={tab} accessibilityRole="button" accessibilityState={{ selected: mode === tab }} onPress={() => setMode(tab)} style={styles.tab}><Text style={{ fontSize: 13, fontWeight: mode === tab ? '700' : '400', color: mode === tab ? theme.colors.accent : theme.colors.textMuted }}>{tab === 'emoji' ? 'Emoji' : '已添加的表情包'}</Text></Pressable>)}
      <Pressable accessibilityRole="button" accessibilityLabel="关闭表情选择" onPress={onClose} style={[styles.tab, styles.close]}><Text style={{ color: theme.colors.textMuted }}>⌄</Text></Pressable>
    </View>
    {mode === 'emoji' ? <FlatList key="emoji" data={emojis} keyExtractor={(item, index) => item + index} numColumns={7} keyboardShouldPersistTaps="handled" style={styles.grid} renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={item} onPress={() => onEmoji(item)} style={styles.cell}><Text style={styles.emoji}>{item}</Text></Pressable>} /> : <>
      {stickerDisabled ? <Text style={[styles.hint, { color: theme.colors.textMuted }]}>{stickerDisabledReason || '语音草稿不能同时添加表情包。'}</Text> : null}
      {failed ? <Pressable accessibilityRole="button" onPress={() => setAttempt(value => value + 1)} style={styles.hint}><Text style={{ color: theme.colors.accent }}>表情包加载失败 · 重试</Text></Pressable> : !data ? <ActivityIndicator color={theme.colors.accent} style={styles.hint} /> : !data.packs.length ? <Text style={[styles.hint, { color: theme.colors.textMuted }]}>还没有已添加的表情包，可在跳蚤市场添加。</Text> : <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.packs} keyboardShouldPersistTaps="handled">
          {data.packs.map(pack => <Pressable key={pack.id} accessibilityRole="button" accessibilityState={{ selected: pack.id === packId }} onPress={() => setPackId(pack.id)} style={[styles.pack, { backgroundColor: pack.id === packId ? theme.colors.accentSoft : theme.colors.surfaceMuted }]}><Text numberOfLines={1} style={{ fontSize: 12, color: pack.id === packId ? theme.colors.accent : theme.colors.text }}>{pack.name}</Text></Pressable>)}
        </ScrollView>
        <FlatList key={packId} data={stickers} keyExtractor={item => item.id} numColumns={6} initialNumToRender={18} maxToRenderPerBatch={12} windowSize={3} style={styles.grid} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={[styles.hint, { color: theme.colors.textMuted }]}>此表情包暂无可用表情。</Text>}
          renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={item.name} disabled={stickerDisabled} onPress={() => onSticker(item)} style={[styles.stickerCell, { opacity: stickerDisabled ? 0.45 : 1 }]}>
            <Image source={{ uri: resolveMediaUrl(item.url) || undefined }} resizeMode="contain" style={styles.sticker} accessibilityIgnoresInvertColors />
          </Pressable>} />
      </>}
    </>}
  </View>
}

const styles = StyleSheet.create({
  panel: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 4, paddingBottom: 4 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tab: { minHeight: 36, paddingHorizontal: 8, justifyContent: 'center' },
  close: { marginLeft: 'auto' },
  grid: { maxHeight: 140 },
  cell: { width: '14.2857%', height: 40, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 24 },
  packs: { gap: 5, paddingBottom: 4 },
  pack: { minHeight: 30, maxWidth: 130, borderRadius: 5, paddingHorizontal: 8, justifyContent: 'center' },
  stickerCell: { width: '16.6667%', height: 51, alignItems: 'center', justifyContent: 'center' },
  sticker: { width: 43, height: 43 },
  hint: { paddingHorizontal: 10, paddingVertical: 8, fontSize: 12 },
})
