import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { PlaybackQueueSheet } from './PlaybackQueueSheet'
import { Screen } from '@/src/components/Screen'
import { MusicArtwork } from './MusicArtwork'
import { useAppTheme } from '@/src/theme'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { useEasMusicPlayer } from './EasMusicPlayer'
import { requireMusicNative, type LocalMusicTrack } from './native'
import { filterLocalMusic, formatMusicTime, type LocalMusicSort } from './music-library'

function Action({ title, onPress, disabled = false }: { title: string; onPress(): void; disabled?: boolean }) {
  const theme = useAppTheme()
  return <Pressable disabled={disabled} accessibilityRole="button" onPress={onPress} style={[styles.action, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: disabled ? 0.45 : 1 }]}><Text style={{ color: theme.colors.accent, fontWeight: '600' }}>{title}</Text></Pressable>
}
function Header({ title, onBack }: { title: string; onBack(): void }) {
  const theme = useAppTheme()
  return <View style={[styles.header, { borderColor: theme.colors.border }]}><Action title="‹ 返回" onPress={onBack} /><Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text></View>
}
export function ListeningSummary() {
  const player = useEasMusicPlayer(); const theme = useAppTheme()
  useEffect(() => { void player.refreshStats() }, [player.refreshStats])
  return <View style={[styles.card, { backgroundColor: theme.colors.surface }]}><Text style={[styles.title, { color: theme.colors.text }]}>听歌时长</Text>
    {player.stats ? <View style={styles.actions}>{[['今日', player.stats.todaySeconds], ['累计', player.stats.totalSeconds], ['在线', player.stats.onlineSeconds], ['本地', player.stats.localSeconds]].map(([label, value]) => <View key={label} style={styles.stat}><Text style={{ color: theme.colors.textMuted }}>{label}</Text><Text style={{ color: theme.colors.text, fontWeight: '700', marginTop: 5 }}>{formatMusicTime(Number(value))}</Text></View>)}</View> : <Text style={{ color: theme.colors.textMuted }}>联网并登录后查看已同步统计。离线播放记录保存在本机。</Text>}
    {player.syncError ? <Text style={{ color: theme.colors.textMuted }}>{player.syncError}</Text> : null}
    <Action title="同步听歌记录" onPress={() => void player.refreshStats()} />
  </View>
}
export function LocalMusicScreen({ onClose }: { onClose?: () => void } = {}) {
  const theme = useAppTheme(); const router = useRouter(); const player = useEasMusicPlayer()
  const [visibleCount, setVisibleCount] = useState(100)
  const [library, setLibrary] = useState<LocalMusicTrack[]>([]); const [query, setQuery] = useState(''); const [sort, setSort] = useState<LocalMusicSort>('importedAt')
  const [error, setError] = useState<string | null>(null); const [importing, setImporting] = useState(false); const [progress, setProgress] = useState(''); const [busyId, setBusyId] = useState<string | null>(null)
  const alive = useRef(true)
  const importLock = useRef(false)
  const refresh = useCallback(async () => { try { const rows = await requireMusicNative().getLibrary(); if (alive.current) setLibrary(rows) } catch (cause) { if (alive.current) setError(getUserFacingErrorMessage(cause, '本地曲库暂时不可用。')) } }, [])
  useEffect(() => { alive.current = true; void refresh(); return () => { alive.current = false } }, [refresh])
  useEffect(() => { if (player.current?.source === 'LOCAL') void refresh() }, [player.current?.id, player.current?.source, refresh])
  const importFiles = async () => {
    if (importLock.current) return
    importLock.current = true
    setImporting(true); setError(null); setProgress('请选择一个或多个音乐文件…')
    const timer = setInterval(() => { void requireMusicNative().getState().then(state => { const p = state.importProgress; if (alive.current && p) setProgress(`正在导入 ${p.completed}/${p.total}`) }).catch(() => undefined) }, 350)
    try { const result = await requireMusicNative().importAudio(); await refresh(); if (alive.current) { setProgress(result.imported + result.skipped + result.failed ? `新增 ${result.imported} 首 · 重复 ${result.skipped} 首 · 失败 ${result.failed} 首` : '未选择音乐文件。'); if (result.failed) setError(result.errors[0]?.error || '部分文件无法读取或授权失效，请重新选择文件。') } }
    catch (cause) { if (alive.current) setError(getUserFacingErrorMessage(cause, '导入未完成，请重新选择文件。')) }
    finally { clearInterval(timer); importLock.current = false; if (alive.current) setImporting(false) }
  }
  const remove = (song: LocalMusicTrack) => Alert.alert('删除导入记录', '仅删除本机曲库记录，不会删除你的原始音乐文件。', [{ text: '取消', style: 'cancel' }, { text: '删除记录', style: 'destructive', onPress: () => {
    setBusyId(song.id)
    void requireMusicNative().removeLocal(song.id).then(refresh).catch(cause => setError(getUserFacingErrorMessage(cause, '删除未完成，请重试。'))).finally(() => setBusyId(null))
  } }])
  const rows = filterLocalMusic(library, query, sort)
  return <Screen><Header title="我的音乐 · 本地音乐" onBack={onClose || (() => router.back())} /><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={{ color: theme.colors.textMuted }}>音乐文件、曲库和封面仅保存在当前设备。只同步有效播放时长，不上传音乐。</Text>
    <View style={styles.actions}><Action title={importing ? '正在导入…' : '导入本地音乐'} disabled={importing} onPress={() => void importFiles()} /><Action title="播放全部" disabled={!rows.length} onPress={() => void player.playLocal(rows[0], rows)} /></View>
    <Text style={{ color: theme.colors.textMuted }}>{library.length} 首 · 总时长 {formatMusicTime(library.reduce((sum, track) => sum + (Number.isFinite(track.duration) ? track.duration : 0), 0))}</Text>
    {progress ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.accent }}>{progress}</Text> : null}
    {error || player.error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.text }}>{error || player.error}</Text> : null}
    <TextInput accessibilityLabel="搜索本地歌曲" placeholder="搜索歌名、歌手或专辑" placeholderTextColor={theme.colors.textMuted} value={query} onChangeText={value => { setQuery(value); setVisibleCount(100) }} style={[styles.search, { color: theme.colors.text, borderColor: theme.colors.border }]} />
    <View style={styles.actions}>{([['歌名', 'title'], ['歌手', 'artist'], ['专辑', 'album'], ['最近导入', 'importedAt'], ['最近播放', 'lastPlayedAt']] as const).map(([label, key]) => <Action key={key} title={`${sort === key ? '✓ ' : ''}${label}`} onPress={() => { setSort(key); setVisibleCount(100) }} />)}</View>
    {!rows.length ? <Text style={{ color: theme.colors.textMuted, paddingVertical: 24 }}>{library.length ? '没有匹配歌曲。' : '尚未导入音乐。支持 MP3、FLAC、M4A、AAC、WAV 和 OGG；具体编码以设备解码能力为准。'}</Text> : null}
    {rows.slice(0, visibleCount).map(song => <View key={song.id} style={[styles.row, { borderColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`播放本地音乐 ${song.title}`} onPress={() => void player.playLocal(song, rows)} style={styles.song}>
        <MusicArtwork uri={song.artwork} label={song.title} style={styles.smallCover} /><View style={styles.flex}><Text numberOfLines={1} style={{ color: theme.colors.text, fontWeight: '700' }}>{song.title}</Text><Text numberOfLines={1} style={{ color: theme.colors.textMuted }}>{song.artist} · {song.album || '未知专辑'}</Text><Text style={{ color: theme.colors.textMuted }}>{formatMusicTime(song.duration)} · 本地{song.trackNumber ? ` · 音轨 ${song.trackNumber}` : ''}</Text></View>
      </Pressable><Action title="删除记录" disabled={busyId === song.id} onPress={() => remove(song)} />
    </View>)}
    {rows.length > visibleCount ? <Action title={`显示更多 · 已显示 ${visibleCount}/${rows.length}`} onPress={() => setVisibleCount(value => value + 100)} /> : null}
    {player.current ? <View style={styles.card}><Text style={{ color: theme.colors.text }}>{player.current.title} · {player.isPlaying ? '正在播放' : '已暂停'}</Text><View style={styles.actions}><Action title={player.isPlaying ? '暂停' : '继续'} onPress={player.toggle} /><Action title="下一首" onPress={() => void player.next()} /><Action title="停止" onPress={player.stop} />{!onClose ? <Action title="完整播放器" onPress={() => router.push('/easmusic/player' as never)} /> : null}</View></View> : null}
    {!onClose ? <ListeningSummary /> : null}
  </ScrollView></Screen>
}
export function EasMusicNowPlayingScreen() {
  const player = useEasMusicPlayer(); const theme = useAppTheme(); const router = useRouter(); const [drag, setDrag] = useState<number | null>(null); const [width, setWidth] = useState(1)
  const {sessionGeneration}=useAuth(); const [queueSession,setQueueSession]=useState<number|null>(null)
  const progress = Math.max(0, Math.min(1, (drag ?? player.currentTime) / Math.max(1, player.duration)))
  const scrub = (x: number) => Math.max(0, Math.min(player.duration, x / Math.max(width, 1) * player.duration))
  return <Screen><Header title="EasMUSIC · 正在播放" onBack={() => router.back()} /><ScrollView contentContainerStyle={styles.content}>
    {player.current ? <>
      <MusicArtwork uri={player.current.coverUrl} label={player.current.title} style={styles.largeCover} />
      <Text style={[styles.hero, { color: theme.colors.text }]}>{player.current.title}</Text><Text style={{ color: theme.colors.textMuted }}>{player.current.artist} · {player.current.source === 'LOCAL' ? '本地音乐' : player.current.playbackMode === 'FULL' ? '完整播放' : player.current.playbackMode === 'PREVIEW' ? '试听' : '在线音乐'}</Text>
      <View accessibilityRole="adjustable" accessibilityLabel="播放进度" accessibilityValue={{ min: 0, max: player.duration, now: player.currentTime }} accessibilityActions={[{ name: 'increment', label: '快进10秒' }, { name: 'decrement', label: '后退10秒' }]} onAccessibilityAction={event => void player.seek(player.currentTime + (event.nativeEvent.actionName === 'increment' ? 10 : -10))}
        onLayout={event => setWidth(event.nativeEvent.layout.width)} onStartShouldSetResponder={() => true} onResponderGrant={event => setDrag(scrub(event.nativeEvent.locationX))} onResponderMove={event => setDrag(scrub(event.nativeEvent.locationX))} onResponderRelease={event => { const value = scrub(event.nativeEvent.locationX); setDrag(null); void player.seek(value) }} onResponderTerminate={() => setDrag(null)} style={styles.seekTouch}>
        <View style={[styles.seekTrack, { backgroundColor: theme.colors.border }]}><View style={{ width: `${progress * 100}%`, height: 4, backgroundColor: theme.colors.accent }} /></View>
      </View>
      <Text style={{ color: theme.colors.textMuted }}>{formatMusicTime(drag ?? player.currentTime)} / {formatMusicTime(player.duration)}{player.isBuffering ? ' · 正在缓冲…' : ''}</Text>
      <View style={styles.actions}><Action title="上一首" onPress={() => void player.previous()} /><Action title={player.isPlaying ? '暂停' : '播放'} onPress={player.toggle} /><Action title="下一首" onPress={() => void player.next()} /><Action title="停止" onPress={player.stop} /></View>
      <View style={styles.actions}><Action title={`循环：${player.repeatMode === 'ONE' ? '单曲' : player.repeatMode === 'ALL' ? '列表' : '关闭'}`} onPress={() => void player.setRepeat(player.repeatMode === 'OFF' ? 'ALL' : player.repeatMode === 'ALL' ? 'ONE' : 'OFF')} /><Action title={`随机：${player.shuffle ? '开启' : '关闭'}`} onPress={() => void player.setShuffle(!player.shuffle)} /><Action title="后退10秒" onPress={() => void player.seek(player.currentTime - 10)} /><Action title="快进10秒" onPress={() => void player.seek(player.currentTime + 10)} /></View>
      {player.error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.text }}>{player.error}</Text> : null}
      <Text style={{ color: theme.colors.textMuted }}>{player.current.source === 'LOCAL' ? '本地歌曲暂无歌词。' : '歌词请查看歌曲资料页。'}</Text>
      <Action title={'播放列表 · '+player.queue.length} onPress={()=>setQueueSession(sessionGeneration)} />
      <PlaybackQueueSheet visible={queueSession===sessionGeneration} player={player} onClose={()=>setQueueSession(null)} />
    </> : <><Text style={{ color: theme.colors.textMuted }}>尚未选择音乐。</Text><Action title="本地音乐" onPress={() => router.push('/easmusic/local' as never)} /></>}
    <ListeningSummary />
  </ScrollView></Screen>
}
const styles = StyleSheet.create({ header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderBottomWidth: StyleSheet.hairlineWidth }, title: { fontSize: 17, fontWeight: '700' }, content: { padding: 16, gap: 16, paddingBottom: 32 }, action: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, card: { padding: 14, gap: 12 }, stat: { minWidth: 110, flex: 1, paddingVertical: 8 }, search: { minHeight: 46, borderWidth: StyleSheet.hairlineWidth, padding: 12 }, row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth }, song: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }, flex: { flex: 1, minWidth: 0 }, smallCover: { width: 48, height: 48 }, largeCover: { width: '100%', maxWidth: 360, aspectRatio: 1, alignSelf: 'center' }, hero: { fontSize: 26, fontWeight: '700' }, seekTouch: { minHeight: 48, justifyContent: 'center' }, seekTrack: { height: 4 } })
