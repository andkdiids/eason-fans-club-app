import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { RemoteImage } from '@/src/components/RemoteImage'
import { ErrorView } from '@/src/components/ErrorView'
import { EmptyView } from '@/src/components/EmptyView'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import {
  easMusicApi,
  type EasMusicContribution,
  type EasMusicContributionConcert,
  type EasMusicContributionTour,
  type EasMusicContributionType,
  type EasMusicLivePhoto,
  type EasMusicSong,
} from '@/src/api/easmusic'
import { getLivePhotoUploadType, getMyLivePhotoCapacity, type MyLivePhotoCategory } from './community'

const SECTIONS = [
  ['OPENING', '开场'], ['MAIN', '主体'], ['TALK', '谈话环节'], ['REQUEST', '点歌'], ['ENCORE', 'Encore'], ['SPECIAL', '特别环节'], ['OTHER', '其他'],
] as const

function Action({ label, onPress, muted = false, disabled = false }: { label: string; onPress: () => void; muted?: boolean; disabled?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.action, { backgroundColor: muted ? theme.colors.surface : theme.colors.accent, borderColor: theme.colors.border, opacity: disabled ? 0.5 : 1 }]}><Text style={{ color: muted ? theme.colors.text : '#fff', fontWeight: '700' }}>{label}</Text></Pressable>
}

function CommunityPage({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useAppTheme()
  const router = useRouter()
  return <Screen edges={['top']}>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/easmusic' as never)} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
      <Text numberOfLines={1} style={[styles.title, { color: theme.colors.text }]}>{title}</Text><View style={styles.back} />
    </View>
    {children}
  </Screen>
}

function Field({ label, value, onChangeText, placeholder, multiline = false }: { label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; multiline?: boolean }) {
  const theme = useAppTheme()
  return <View style={styles.field}><Text style={[styles.label, { color: theme.colors.text }]}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={theme.colors.textMuted} multiline={multiline} style={[styles.input, multiline && styles.multiline, { color: theme.colors.text, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} /></View>
}

function SelectRows<T extends { id: string }>({ items, selected, label, title, onSelect }: { items: T[]; selected: string; label: (item: T) => string; title: string; onSelect: (item: T) => void }) {
  const theme = useAppTheme()
  return <View style={styles.field}><Text style={[styles.label, { color: theme.colors.text }]}>{title}</Text><View style={styles.optionList}>{items.map((item) => <Pressable accessibilityRole="button" key={item.id} onPress={() => onSelect(item)} style={[styles.option, { borderColor: item.id === selected ? theme.colors.accent : theme.colors.border, backgroundColor: item.id === selected ? theme.colors.surfaceMuted : theme.colors.surface }]}><Text numberOfLines={2} style={{ color: theme.colors.text }}>{label(item)}</Text></Pressable>)}{!items.length ? <EmptyView message="暂时没有可选项目" /> : null}</View></View>
}

export function EasMusicContributionScreen() {
  const { status } = useAuth()
  const theme = useAppTheme()
  const [type, setType] = useState<EasMusicContributionType>('SHOW')
  const [tours, setTours] = useState<EasMusicContributionTour[]>([])
  const [concerts, setConcerts] = useState<EasMusicContributionConcert[]>([])
  const [items, setItems] = useState<EasMusicContribution[]>([])
  const [selectedTour, setSelectedTour] = useState('')
  const [selectedConcert, setSelectedConcert] = useState('')
  const [city, setCity] = useState(''); const [countryOrRegion, setCountryOrRegion] = useState('中国'); const [date, setDate] = useState(''); const [venue, setVenue] = useState(''); const [description, setDescription] = useState('')
  const [query, setQuery] = useState(''); const [matches, setMatches] = useState<EasMusicSong[]>([]); const [songs, setSongs] = useState<(EasMusicSong & { section: typeof SECTIONS[number][0] })[]>([])
  const [editId, setEditId] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [tourResult, concertResult, mine] = await Promise.all([easMusicApi.contributionOptions('tours'), easMusicApi.contributionOptions('concerts'), status === 'authenticated' ? easMusicApi.contributions() : Promise.resolve({ contributions: [] })])
      setTours(tourResult.tours || []); setConcerts(concertResult.concerts || []); setItems(mine.contributions)
    } catch (cause) { setError(getUserFacingErrorMessage(cause, '现场资料暂时无法加载，请稍后重试。')) }
    finally { setLoading(false) }
  }, [status])
  useEffect(() => { void load() }, [load])

  const clearForm = () => { setEditId(null); setSelectedTour(''); setSelectedConcert(''); setCity(''); setCountryOrRegion('中国'); setDate(''); setVenue(''); setDescription(''); setSongs([]); setMatches([]); setQuery('') }
  const beginEdit = async (contribution: EasMusicContribution) => {
    setError(null); setBusy(true)
    try {
      setType(contribution.type); setEditId(contribution.id)
      const payload = contribution.payload
      if (contribution.type === 'SHOW') {
        setSelectedTour(String(payload.tourId || '')); setCity(String(payload.city || '')); setCountryOrRegion(String(payload.countryOrRegion || '中国')); setDate(String(payload.concertDate || '').slice(0, 10)); setVenue(String(payload.venue || '')); setDescription(String(payload.description || ''))
      } else {
        setSelectedConcert(String(payload.targetShowId || contribution.targetShowId || ''))
        const rawItems = Array.isArray(payload.items) ? payload.items as Record<string, unknown>[] : []
        const selected = await Promise.all(rawItems.filter((row) => typeof row.songId === 'string').map(async (row) => {
          const result = await easMusicApi.song(String(row.songId))
          const section = SECTIONS.some(([value]) => value === row.section) ? row.section as typeof SECTIONS[number][0] : 'MAIN'
          return { ...result.song, section }
        }))
        setSongs(selected)
      }
    } catch (cause) { setError(getUserFacingErrorMessage(cause, '这条投稿暂时无法编辑。')) }
    finally { setBusy(false) }
  }

  const searchSongs = async () => {
    if (!query.trim()) return
    setBusy(true); setError(null)
    try { setMatches((await easMusicApi.search(query.trim())).songs) }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '歌曲暂时无法搜索，请稍后重试。')) }
    finally { setBusy(false) }
  }

  const submit = async (confirmDuplicate = false) => {
    if (busy) return
    setBusy(true); setError(null)
    const payload = type === 'SHOW'
      ? { tourId: selectedTour, city, countryOrRegion: countryOrRegion.trim() || '中国', venue: venue || null, concertDate: date, startTime: null, endTime: null, title: null, posterUrl: null, description: description || null, stageType: 'NORMAL' }
      : { targetShowId: selectedConcert, items: songs.map((song, index) => ({ songId: song.id, displayName: song.title, section: type === 'ENCORE' ? 'ENCORE' : song.section, versionName: null, note: null, isEncore: type === 'ENCORE' || song.section === 'ENCORE', isRequest: false, isDebut: false, isGuest: false, isMedley: false, isSpecial: song.section === 'SPECIAL', position: index + 1 })) }
    try {
      if (editId) await easMusicApi.updateContribution(editId, payload, confirmDuplicate)
      else await easMusicApi.createContribution(type, payload, confirmDuplicate)
      clearForm(); await load()
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'POSSIBLE_DUPLICATE' && !confirmDuplicate) {
        setBusy(false)
        Alert.alert('发现相似场次', '已有相近的演出场次。仍要提交这份资料吗？', [{ text: '再检查一下', style: 'cancel' }, { text: '仍要提交', onPress: () => void submit(true) }])
      } else setError(getUserFacingErrorMessage(cause, '提交未完成，请稍后重试。'))
    } finally { setBusy(false) }
  }

  const withdraw = (item: EasMusicContribution) => Alert.alert('撤回这条投稿？', '撤回后将无法继续审核。', [{ text: '取消', style: 'cancel' }, { text: '撤回', style: 'destructive', onPress: async () => { try { await easMusicApi.withdrawContribution(item.id); await load() } catch (cause) { setError(getUserFacingErrorMessage(cause, '暂时无法撤回，请稍后重试。')) } } }])
  const addSong = (song: EasMusicSong) => { if (!songs.some((item) => item.id === song.id)) setSongs((current) => [...current, { ...song, section: type === 'ENCORE' ? 'ENCORE' : 'MAIN' }]); setMatches([]) }
  const updateSection = (songId: string, section: typeof SECTIONS[number][0]) => setSongs((current) => current.map((song) => song.id === songId ? { ...song, section } : song))
  const removeSong = (songId: string) => setSongs((current) => current.filter((song) => song.id !== songId))

  return <CommunityPage title="提交现场资料"><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    {status !== 'authenticated' ? <View style={styles.panel}><Text style={{ color: theme.colors.text }}>登录后可以提交和管理现场资料。</Text></View> : <>
      {error ? <ErrorView message={error} onRetry={() => void load()} /> : null}
      <View style={styles.panel}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>{editId ? '编辑待审核资料' : '提交新资料'}</Text>
        <View style={styles.actionRow}>{([['SHOW', '演出场次'], ['SETLIST', '歌单'], ['ENCORE', 'Encore']] as const).map(([value, label]) => <Action key={value} muted={type !== value} disabled={busy || Boolean(editId)} label={label} onPress={() => { setType(value); setSongs([]) }} />)}</View>
        {type === 'SHOW' ? <>
          <SelectRows items={tours} selected={selectedTour} title="所属巡演" label={(tour) => tour.name} onSelect={(tour) => setSelectedTour(tour.id)} />
          <Field label="城市" value={city} onChangeText={setCity} placeholder="填写演出城市" />
          <Field label="国家 / 地区" value={countryOrRegion} onChangeText={setCountryOrRegion} placeholder="中国" />
          <Field label="日期" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
          <Field label="场馆（选填）" value={venue} onChangeText={setVenue} placeholder="填写场馆名称" />
          <Field label="补充说明（选填）" value={description} onChangeText={setDescription} multiline />
        </> : <>
          <SelectRows items={concerts} selected={selectedConcert} title="对应场次" label={(concert) => `${concert.MusicTour.name} · ${concert.city} · ${new Date(concert.concertDate).toLocaleDateString()}`} onSelect={(concert) => setSelectedConcert(concert.id)} />
          <View style={styles.searchRow}><TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => void searchSongs()} placeholder="搜索已公开歌曲" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]} /><Action label="搜索" onPress={() => void searchSongs()} disabled={busy} /></View>
          {matches.map((song) => <Pressable key={song.id} onPress={() => addSong(song)} style={styles.row}><Text style={[styles.flex, { color: theme.colors.text }]}>{song.title} · {song.artist}</Text><Text style={{ color: theme.colors.accent }}>添加</Text></Pressable>)}
          {songs.map((song) => <View key={song.id} style={styles.row}><View style={styles.flex}><Text style={{ color: theme.colors.text }}>{song.title}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sectionChoices}>{SECTIONS.map(([value, label]) => <Pressable key={value} onPress={() => updateSection(song.id, value)}><Text style={{ color: song.section === value ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text></Pressable>)}</ScrollView></View><Pressable onPress={() => removeSong(song.id)}><Text style={styles.danger}>移除</Text></Pressable></View>)}
          {!songs.length ? <EmptyView message="请选择曲库中的歌曲后提交" /> : null}
        </>}
        <View style={styles.actionRow}><Action label={busy ? '正在提交…' : editId ? '保存修改' : '提交审核'} disabled={busy || (type === 'SHOW' ? !selectedTour || !city.trim() || !date.trim() : !selectedConcert || !songs.length)} onPress={() => void submit()} />{editId ? <Action label="取消编辑" muted disabled={busy} onPress={clearForm} /> : null}</View>
      </View>
      <View style={styles.panel}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>我的投稿</Text>{items.map((item) => <View key={item.id} style={styles.contributionRow}><View style={styles.flex}><Text style={{ color: theme.colors.text, fontWeight: '700' }}>{item.type === 'SHOW' ? '演出场次' : item.type === 'ENCORE' ? 'Encore' : '歌单'} · {item.status === 'PENDING' ? '审核中' : item.status === 'APPROVED' ? '已通过' : item.status === 'REJECTED' ? '未通过' : '已撤回'}</Text><Text style={{ color: theme.colors.textMuted, marginTop: 4 }}>{item.targetShow ? `${item.targetShow.MusicTour.name} · ${item.targetShow.city}` : new Date(item.createdAt).toLocaleDateString()}</Text>{item.reviewNote ? <Text style={{ color: theme.colors.textMuted, marginTop: 4 }}>{item.reviewNote}</Text> : null}</View>{item.status === 'PENDING' ? <View style={styles.pendingActions}><Pressable accessibilityRole="button" onPress={() => void beginEdit(item)}><Text style={{ color: theme.colors.accent }}>编辑</Text></Pressable><Pressable accessibilityRole="button" onPress={() => withdraw(item)}><Text style={styles.danger}>撤回</Text></Pressable></View> : null}</View>)}{!items.length && !loading ? <EmptyView message="还没有投稿记录" /> : null}{loading ? <ActivityIndicator color={theme.colors.accent} /> : null}</View>
    </>}
  </ScrollView></CommunityPage>
}

export function EasMusicLivePhotosSection({ attendanceId }: { attendanceId: string }) {
  const theme = useAppTheme()
  const [expanded, setExpanded] = useState(false); const [photos, setPhotos] = useState<EasMusicLivePhoto[]>([]); const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null); const [category, setCategory] = useState<MyLivePhotoCategory>('TICKET'); const [watermark, setWatermark] = useState(true); const [busy, setBusy] = useState(false)
  const refresh = useCallback(async () => { setLoading(true); setError(null); try { setPhotos((await easMusicApi.livePhotos(attendanceId)).photos) } catch (cause) { setError(getUserFacingErrorMessage(cause, '现场照片暂时无法加载。')) } finally { setLoading(false) } }, [attendanceId])
  useEffect(() => { if (expanded) void refresh() }, [expanded, refresh])
  const ticketCount = photos.filter((photo) => photo.category === 'TICKET').length; const liveCount = photos.filter((photo) => photo.category === 'LIVE').length
  const room = getMyLivePhotoCapacity(category, ticketCount, liveCount)
  const choosePhotos = async () => {
    const generation = apiClient.getSessionGeneration()
    const isCurrent = () => generation === apiClient.getSessionGeneration()
    if (!room || busy) return
    let result: ImagePicker.ImagePickerResult
    try {
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 1 })
    } catch {
      setError('无法打开照片，请检查相册权限后重试。')
      return
    }
    if (!isCurrent() || result.canceled || !result.assets.length) return
    const selected = result.assets.slice(0, room).map((asset) => {
      const uploadType = getLivePhotoUploadType(asset.mimeType, asset.fileName, asset.uri)
      return uploadType ? {
        uri: asset.uri,
        name: asset.fileName || `live-photo-${Date.now()}-${Math.random().toString(16).slice(2)}.${uploadType.extension}`,
        type: uploadType.mimeType,
      } : null
    })
    if (selected.some((asset) => !asset)) { setError('请选择 JPEG、PNG、WebP 或 AVIF 格式的照片。'); return }
    setBusy(true); setError(null)
    try { await easMusicApi.uploadLivePhotos(attendanceId, category, watermark, selected.filter((asset): asset is NonNullable<typeof asset> => asset !== null)); if (isCurrent()) await refresh() }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '照片上传未完成，请稍后重试。')) }
    finally { setBusy(false) }
  }
  const deletePhoto = (photo: EasMusicLivePhoto) => Alert.alert('删除这张照片？', '删除后无法恢复。', [{ text: '取消', style: 'cancel' }, { text: '删除', style: 'destructive', onPress: async () => { try { await easMusicApi.deleteLivePhoto(attendanceId, photo.id); setPhotos((current) => current.filter((item) => item.id !== photo.id)) } catch (cause) { setError(getUserFacingErrorMessage(cause, '暂时无法删除，请稍后重试。')) } } }])
  const movePhoto = async (photo: EasMusicLivePhoto, direction: 'previous' | 'next') => { try { setPhotos((await easMusicApi.reorderLivePhoto(attendanceId, photo.id, direction)).photos) } catch (cause) { setError(getUserFacingErrorMessage(cause, '暂时无法调整顺序，请稍后重试。')) } }
  return <View style={[styles.photoPanel, { borderColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" onPress={() => setExpanded((value) => !value)} style={styles.photoHeading}><Text style={{ color: theme.colors.text, fontWeight: '700' }}>现场照片　{photos.length}/8</Text><Text style={{ color: theme.colors.accent }}>{expanded ? '收起' : '管理'}</Text></Pressable>
    {expanded ? <View style={styles.photoContent}>
      {error ? <ErrorView message={error} onRetry={() => void refresh()} /> : null}
      <Text style={{ color: theme.colors.textMuted }}>票根 {ticketCount}/2 · 现场 {liveCount}/6</Text>
      <View style={styles.actionRow}><Action label={category === 'TICKET' ? '票根' : '票根分类'} muted={category !== 'TICKET'} onPress={() => setCategory('TICKET')} /><Action label={category === 'LIVE' ? '现场照片' : '现场分类'} muted={category !== 'LIVE'} onPress={() => setCategory('LIVE')} /></View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: watermark }} onPress={() => setWatermark((value) => !value)} style={styles.watermark}><Text style={{ color: theme.colors.text }}>{watermark ? '☑' : '□'} 添加个人标识水印</Text></Pressable>
      <Action label={busy ? '正在处理…' : `选择照片（还可添加 ${room} 张）`} disabled={busy || room <= 0} onPress={() => void choosePhotos()} />
      {loading ? <ActivityIndicator color={theme.colors.accent} /> : photos.map((photo, index) => <View key={photo.id} style={styles.photoRow}><RemoteImage uri={photo.imageUrl} label={photo.category === 'TICKET' ? '票根照片' : '现场照片'} style={styles.photoImage} /><View style={styles.flex}><Text style={{ color: theme.colors.text }}>{photo.category === 'TICKET' ? '票根' : '现场'}{photo.watermarked ? ' · 已加标识' : ''}</Text><Text style={{ color: theme.colors.textMuted }}>{photo.width} × {photo.height}</Text><View style={styles.actionRow}><Pressable accessibilityRole="button" disabled={index === 0} onPress={() => void movePhoto(photo, 'previous')}><Text style={{ color: index === 0 ? theme.colors.textMuted : theme.colors.accent }}>前移</Text></Pressable><Pressable accessibilityRole="button" disabled={index === photos.length - 1} onPress={() => void movePhoto(photo, 'next')}><Text style={{ color: index === photos.length - 1 ? theme.colors.textMuted : theme.colors.accent }}>后移</Text></Pressable><Pressable accessibilityRole="button" onPress={() => deletePhoto(photo)}><Text style={styles.danger}>删除</Text></Pressable></View></View></View>)}
      {!loading && !photos.length ? <EmptyView message="还没有现场照片" /> : null}
    </View> : null}
  </View>
}

const styles = StyleSheet.create({
  header: { minHeight: 56, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 70, minHeight: 44, justifyContent: 'center' }, title: { fontSize: 17, fontWeight: '700', flex: 1, textAlign: 'center' }, content: { padding: 16, paddingBottom: 36, gap: 14 },
  panel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: 13, gap: 11 }, sectionTitle: { fontSize: 17, fontWeight: '700' }, field: { gap: 5 }, label: { fontSize: 13, fontWeight: '600' }, input: { minHeight: 44, borderWidth: 1, borderRadius: 7, paddingHorizontal: 10 }, multiline: { minHeight: 86, paddingTop: 9, textAlignVertical: 'top' }, action: { minHeight: 42, minWidth: 80, paddingHorizontal: 12, borderRadius: 7, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' }, actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }, optionList: { gap: 6 }, option: { minHeight: 42, borderWidth: 1, borderRadius: 7, padding: 9, justifyContent: 'center' }, searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' }, row: { minHeight: 46, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#E5E7EB', flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }, flex: { flex: 1, minWidth: 0 }, sectionChoices: { gap: 12, paddingTop: 8 }, danger: { color: '#B42318', fontWeight: '600' }, contributionRow: { paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#E5E7EB', flexDirection: 'row', gap: 10, alignItems: 'center' }, pendingActions: { gap: 10 }, photoPanel: { borderWidth: 1, borderRadius: 8, marginTop: 8 }, photoHeading: { minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, photoContent: { padding: 10, gap: 10 }, watermark: { minHeight: 44, justifyContent: 'center' }, photoRow: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#E5E7EB' }, photoImage: { width: 92, height: 92, borderRadius: 7 },
})
