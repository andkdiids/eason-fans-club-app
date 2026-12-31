import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { RemoteImage } from '@/src/components/RemoteImage'
import { ErrorView } from '@/src/components/ErrorView'
import { EmptyView } from '@/src/components/EmptyView'
import { GlobalShareButton } from '@/src/components/GlobalShareButton'
import { useAppTheme } from '@/src/theme'
import { useAuth } from '@/src/auth/AuthProvider'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { SessionReadCache } from '@/src/lib/session-read-cache'
import { getConcertRowTourName } from '@/src/lib/easmusic-concert-row'
import { easMusicApi, type EasMusicAlbum, type EasMusicCassetteSong, type EasMusicConcert, type EasMusicRatingItem, type EasMusicReview, type EasMusicSong, type EasMusicTour } from '@/src/api/easmusic'
import { useEasMusicPlayer } from './EasMusicPlayer'
import { CassetteDeck } from './CassetteDeck'
import Svg, { Path, Circle } from 'react-native-svg'
import { musicPlaybackActionLabel } from './playback-source'
import { EasMusicRatingPanel } from './EasMusicRatingPanel'
import { refreshCassetteSongs, selectCassetteSongs } from './cassette'
import { EasMusicLivePhotosSection } from './EasMusicCommunity'

type Resource<T> = { data: T | null; loading: boolean; error: string | null; reload: () => void }
type ResourceSnapshot<T> = { generation:number; authGeneration:number; key:string; data:T|null; loading:boolean; error:string|null }
// Catalogue data can contain viewer-specific likes and preview availability.
// Keep short display snapshots in memory, not playback URLs or private files.
const catalogueCache = new SessionReadCache(() => apiClient.getSessionGeneration())
function useResource<T>(loader: () => Promise<T>, key: string): Resource<T> {
  const {sessionGeneration:authGeneration}=useAuth()
  const generation=apiClient.getSessionGeneration()
  const cacheKey=JSON.stringify(['catalogue',authGeneration,key])
  const [snapshot,setSnapshot]=useState<ResourceSnapshot<T>|null>(null)
  const [nonce, setNonce] = useState(0)
  const current=snapshot?.generation===generation&&snapshot.authGeneration===authGeneration&&snapshot.key===key?snapshot:null
  const cached=current?null:catalogueCache.peek<T>(cacheKey,60_000)
  const reload = useCallback(() => {catalogueCache.forget(cacheKey);setNonce(value=>value+1)}, [cacheKey,setNonce])
  useFocusEffect(useCallback(() => {
    let active = true
    const prior=catalogueCache.peek<T>(cacheKey,60_000)
    const owner=generation
    const identity={generation:owner,authGeneration,key}
    setSnapshot(previous => ({...identity,data:prior ?? (nonce > 0 && previous?.generation===owner && previous.authGeneration===authGeneration && previous.key===key ? previous.data : null),loading:true,error:null}))
    void catalogueCache.read(cacheKey,loader,15_000).then((data) => {
      if (active&&apiClient.getSessionGeneration()===owner) setSnapshot({...identity,data,loading:false,error:null})
    }).catch((cause: unknown) => {
      if (!active||apiClient.getSessionGeneration()!==owner)return
      const status=typeof cause==='object'&&cause!==null&&'status' in cause?cause.status:undefined
      const denied=status===401||status===403||status===404||status===410
      setSnapshot({...identity,data:denied?null:catalogueCache.peek<T>(cacheKey,60_000),loading:false,error:getUserFacingErrorMessage(cause,'加载失败，请稍后重试。')})
    })
    return () => { active = false }
  }, [key, loader, nonce, generation, authGeneration, cacheKey,setSnapshot]))
  return {data:current?current.data:cached,loading:current?.loading??true,error:current?.error??null,reload}
}

function useIdParam(name: string) {
  const params = useLocalSearchParams<Record<string, string | string[]>>()
  const value = params[name]
  return Array.isArray(value) ? value[0] || '' : value || ''
}

function Page({ title, subtitle, children, actions, root = false }: { title: string; subtitle?: string; children: React.ReactNode; actions?: React.ReactNode; root?: boolean }) {
  const theme = useAppTheme()
  const router = useRouter()
  return <Screen edges={['top']}>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
      {!root ? <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/easmusic' as never)} style={styles.back}><Text style={{ color: theme.colors.accent, fontSize: 16 }}>‹ 返回</Text></Pressable> : null}
      <View style={[styles.headerTitle, root&&{alignItems:'flex-start',paddingHorizontal:4}]}><Text numberOfLines={1} style={[styles.pageTitle, { color: theme.colors.text }]}>{title}</Text>{subtitle ? <Text numberOfLines={1} style={[styles.pageSubtitle, { color: theme.colors.textMuted }]}>{subtitle}</Text> : null}</View>
      <View style={styles.headerActions}>{actions}</View>
    </View>
    {children}
  </Screen>
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  const theme = useAppTheme()
  return <View style={styles.section}>
    <View style={styles.sectionHeading}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>{title}</Text>{action}</View>
    {children}
  </View>
}

function LinkButton({ label, onPress, muted = false }: { label: string; onPress: () => void; muted?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.linkButton, { backgroundColor: muted ? theme.colors.surface : theme.colors.accent }]}><Text style={[styles.linkText, { color: muted ? theme.colors.text : '#FFFFFF' }]}>{label}</Text></Pressable>
}

function Loading() { const theme = useAppTheme(); return <View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /><Text style={[styles.loadingText, { color: theme.colors.textMuted }]}>正在加载</Text></View> }
function ResultState<T>({ resource, children }: { resource: Resource<T>; children: (data: T) => React.ReactNode }) {
  if (resource.loading && !resource.data) return <Loading />
  if (resource.error && !resource.data) return <ErrorView message={resource.error} onRetry={resource.reload} />
  if (!resource.data) return <EmptyView />
  return <>{children(resource.data)}</>
}

function AlbumRow({ album, onPress }: { album: EasMusicAlbum; onPress: () => void }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.albumRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
    <RemoteImage uri={album.coverUrl} label={album.name} style={styles.albumCover} />
    <View style={styles.flex}><Text numberOfLines={2} style={[styles.rowTitle, { color: theme.colors.text }]}>{album.name}</Text><Text numberOfLines={1} style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{album.artist} · {album.releaseYear}</Text>{album.description ? <Text numberOfLines={2} style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{album.description}</Text> : null}</View>
    <Text style={{ color: theme.colors.textMuted }}>›</Text>
  </Pressable>
}

function SongRow({ song, onPress, queue }: { song: EasMusicSong; onPress: () => void; queue?: EasMusicSong[] }) {
  const theme = useAppTheme()
  const player = useEasMusicPlayer()
  return <View style={[styles.songRow, { borderBottomColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.songMain}>
      <RemoteImage uri={song.coverUrl} label={song.title} style={styles.songCover} />
      <View style={styles.flex}><Text numberOfLines={1} style={[styles.rowTitle, { color: theme.colors.text }]}>{song.title}</Text><Text numberOfLines={1} style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{song.artist}{song.album?.name ? ` · ${song.album.name}` : ''}</Text></View>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`${musicPlaybackActionLabel(song)}${song.title}`} onPress={() => void player.play(song, queue)} style={styles.play}><Text style={{ color: theme.colors.accent }}>▶</Text>{song.fullPlaybackAvailable === true ? <Text numberOfLines={1} style={{color:theme.colors.textMuted,fontSize:10}}>完整播放</Text> : null}</Pressable>
  </View>
}

function ReviewRow({ review, onPress }: { review: EasMusicReview; onPress: () => void }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.reviewRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
    <RemoteImage uri={review.coverUrl || review.album.coverUrl} label={review.title} style={styles.reviewCover} />
    <View style={styles.flex}><Text numberOfLines={2} style={[styles.rowTitle, { color: theme.colors.text }]}>{review.title}</Text><Text numberOfLines={2} style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{review.content || review.album.name}</Text><Text style={[styles.rowMeta, { color: theme.colors.textMuted }]}>♥ {review.likeCount}　收藏 {review.favoriteCount}</Text></View>
  </Pressable>
}

function ConcertRow({ concert, tourName, onPress }: { concert: EasMusicConcert; tourName?: string; onPress: () => void }) {
  const theme = useAppTheme()
  const displayTourName = getConcertRowTourName(concert.tour, tourName)
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.concertRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
    {concert.resolvedPosterUrl || concert.posterUrl ? <RemoteImage uri={concert.resolvedPosterUrl || concert.posterUrl} label={concert.title} style={styles.concertCover} /> : null}
    <View style={styles.flex}><Text numberOfLines={2} style={[styles.rowTitle, { color: theme.colors.text }]}>{concert.title}</Text><Text style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{concert.city} · {new Date(concert.concertDate).toLocaleDateString()}</Text>{displayTourName || concert.venue ? <Text style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{displayTourName}{displayTourName && concert.venue ? ' · ' : ''}{concert.venue || ''}</Text> : null}</View>
  </Pressable>
}

export function EasMusicHomeScreen() {
  const router = useRouter()
  const theme=useAppTheme(); const [dragging,setDragging]=useState(false)
  const [cassette, setCassette] = useState<EasMusicCassetteSong[]>([])
  const loader = useCallback(() => easMusicApi.home(), [])
  const resource = useResource(loader, 'home')
  useEffect(() => { if (resource.data) setCassette(selectCassetteSongs(resource.data.cassette)) }, [resource.data])
  const refreshCassette = () => { const data = resource.data; if (data) setCassette(previous => refreshCassetteSongs(data.cassette, previous)) }
  const entries=[
    {label:'专辑',path:'/easmusic/albums',icon:'M4 5h16v14H4zM8 10h8m-8 4h8'},
    {label:'歌曲榜',path:'/easmusic/ratings?target=song',icon:'M5 19v-8m7 8V5m7 14v-5M3 20h18'},
    {label:'专辑榜',path:'/easmusic/ratings?target=album',icon:'M5 19h14M7 19v-5h3v5m2 0V9h3v10m2 0V5h3v14'},
    {label:'我的音乐',path:'/easmusic/local',icon:'M5 18a2 2 0 1 0 4 0V6l10-2v12a2 2 0 1 1-2-2V8L9 10'},
    {label:'正在播放',path:'/easmusic/player',icon:'M6 4l14 8-14 8z'},
    {label:'我的评分',path:'/easmusic/my-ratings',icon:'M12 3l3 6 7 .9-5 5 1.2 7L12 19l-6.2 3 1.2-7-5-5 7-.9z'},
    {label:'专辑鉴赏',path:'/easmusic/reviews',icon:'M4 5h6l2 2 2-2h6v15h-6l-2-2-2 2H4z'},
    {label:'现场',path:'/easmusic/live',icon:'M3 18h18M6 18V6m12 12V6M6 6h12M9 10v4m6-4v4'},
    {label:'我的现场',path:'/easmusic/my-live',icon:'M4 4h16v16H4zM8 14l3 3 5-7'},
    {label:'提交现场资料',path:'/easmusic/contribute',icon:'M12 4v12m-5-7 5-5 5 5M5 16v4h14v-4'},
  ]
  return <Page root title="EasMusic" actions={<Pressable accessibilityRole="button" accessibilityLabel="搜索音乐" onPress={() => router.push('/easmusic/search' as never)} style={[styles.musicSearch,{backgroundColor:theme.colors.surfaceMuted}]}><Svg width={22} height={22} viewBox="0 0 24 24"><Circle cx={10.5} cy={10.5} r={6.5} fill="none" stroke={theme.colors.text} strokeWidth={1.8}/><Path d="M16 16l5 5" stroke={theme.colors.text} strokeWidth={1.8} strokeLinecap="round"/></Svg><Text style={{color:theme.colors.text,fontWeight:'600',fontSize:13}}>搜索</Text></Pressable>}>
    <ScrollView scrollEnabled={!dragging} removeClippedSubviews={false} contentContainerStyle={styles.musicHome}>
      <CassetteDeck songs={resource.data?cassette:[]} onDragging={setDragging} onRefresh={refreshCassette} />
      <View style={[styles.musicNavigation,{borderColor:theme.colors.border,backgroundColor:theme.colors.surface}]}>
        {entries.map((entry)=><Pressable key={entry.path} accessibilityRole="button" onPress={()=>router.push(entry.path as never)} style={({pressed})=>[styles.musicNavItem,{opacity:pressed?0.65:1}]}><Svg width={24} height={24} viewBox="0 0 24 24"><Path d={entry.icon} fill="none" stroke={theme.colors.accent} strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6}/></Svg><Text numberOfLines={1} adjustsFontSizeToFit style={[styles.musicNavLabel,{color:theme.colors.text}]}>{entry.label}</Text></Pressable>)}
      </View>
      <ResultState resource={resource}>{(data) => <>
        <Section title="精选专辑" action={<Pressable onPress={() => router.push('/easmusic/albums' as never)}><Text style={styles.link}>全部 ›</Text></Pressable>}>
          {data.albums.length ? data.albums.map((album) => <AlbumRow key={album.id} album={album} onPress={() => router.push(`/easmusic/album/${encodeURIComponent(album.id)}` as never)} />) : <EmptyView message="暂时没有精选专辑" />}
        </Section>
        <Section title="专辑鉴赏" action={<Pressable onPress={() => router.push('/easmusic/reviews' as never)}><Text style={styles.link}>更多 ›</Text></Pressable>}>
          {data.reviews.length ? data.reviews.map((review) => <ReviewRow key={review.id} review={review} onPress={() => router.push(`/easmusic/review/${encodeURIComponent(review.id)}` as never)} />) : <EmptyView message="暂时没有专辑鉴赏" />}
        </Section>
        <Section title="巡演与演出" action={<Pressable onPress={() => router.push('/easmusic/live' as never)}><Text style={styles.link}>查看现场 ›</Text></Pressable>}>
          {data.tours.map((tour) => <TourRow key={tour.id} tour={tour} onPress={() => router.push(`/easmusic/tour/${encodeURIComponent(tour.id)}` as never)} />)}
          {data.concerts.slice(0, 3).map((concert) => <ConcertRow key={concert.id} concert={concert} onPress={() => router.push(`/easmusic/concert/${encodeURIComponent(concert.id)}` as never)} />)}
        </Section>
      </>}</ResultState>
    </ScrollView>
  </Page>
}

export function EasMusicAlbumsScreen() {
  const router = useRouter(); const [page, setPage] = useState(1); const [items, setItems] = useState<EasMusicAlbum[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null); const [hasMore, setHasMore] = useState(true)
  const load = useCallback(async (target = 1, append = false) => { setLoading(true); setError(null); try { const response = await easMusicApi.albums(target); setItems((current) => append ? [...current, ...response.albums] : response.albums); setPage(target); setHasMore(target < response.totalPages) } catch (cause) { setError(getUserFacingErrorMessage(cause, '专辑暂时无法加载，请稍后重试。')) } finally { setLoading(false) } }, [])
  useEffect(() => { void load() }, [load])
  return <Page title="专辑" subtitle="EasMusic"><ScrollView contentContainerStyle={styles.content}>{error ? <ErrorView message={error} onRetry={() => void load(page)} /> : null}{items.map((album) => <AlbumRow key={album.id} album={album} onPress={() => router.push(`/easmusic/album/${encodeURIComponent(album.id)}` as never)} />)}{!loading && !items.length && !error ? <EmptyView message="暂时没有公开专辑" /> : null}{loading ? <Loading /> : null}{hasMore && !loading ? <LinkButton label="加载更多" muted onPress={() => void load(page + 1, true)} /> : null}</ScrollView></Page>
}

export function EasMusicSearchScreen() {
  const theme = useAppTheme(); const router = useRouter(); const [query, setQuery] = useState(''); const [submitted, setSubmitted] = useState(''); const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null); const [data, setData] = useState<Awaited<ReturnType<typeof easMusicApi.search>> | null>(null)
  const search = async () => { const term = query.trim(); if (!term) return; setSubmitted(term); setLoading(true); setError(null); try { setData(await easMusicApi.search(term)) } catch (cause) { setError(getUserFacingErrorMessage(cause, '搜索暂时无法完成，请稍后重试。')) } finally { setLoading(false) } }
  return <Page title="搜索" subtitle="歌曲、专辑与现场"><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}><View style={styles.searchRow}><TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => void search()} placeholder="搜索歌曲、专辑、巡演" placeholderTextColor={theme.colors.textMuted} returnKeyType="search" style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} /><LinkButton label="搜索" onPress={() => void search()} /></View>{loading ? <Loading /> : null}{error ? <ErrorView message={error} onRetry={() => void search()} /> : null}{data ? <>
    <Section title="歌曲">{data.songs.length ? data.songs.map((song) => <SongRow key={song.id} song={song} queue={data.songs} onPress={() => router.push(`/easmusic/song/${encodeURIComponent(song.id)}` as never)} />) : <EmptyView message="没有找到歌曲" />}</Section>
    <Section title="专辑">{data.albums.length ? data.albums.map((album) => <AlbumRow key={album.id} album={album} onPress={() => router.push(`/easmusic/album/${encodeURIComponent(album.id)}` as never)} />) : <EmptyView message="没有找到专辑" />}</Section>
    <Section title="巡演">{data.tours.length ? data.tours.map((tour) => <TourRow key={tour.id} tour={tour} onPress={() => router.push(`/easmusic/tour/${encodeURIComponent(tour.id)}` as never)} />) : <EmptyView message="没有找到巡演" />}</Section>
    <Section title="演出场次">{data.concerts.length ? data.concerts.map((concert) => <ConcertRow key={concert.id} concert={concert} onPress={() => router.push(`/easmusic/concert/${encodeURIComponent(concert.id)}` as never)} />) : <EmptyView message="没有找到演出场次" />}</Section>
  </> : submitted && !loading && !error ? <EmptyView message="没有找到相关内容" /> : null}</ScrollView></Page>
}

export function EasMusicAlbumScreen() {
  const theme = useAppTheme(); const id = useIdParam('albumId'); const router = useRouter(); const { status } = useAuth(); const [liked, setLiked] = useState<boolean | null>(null); const [busy, setBusy] = useState(false)
  const loader = useCallback(() => easMusicApi.album(id), [id]); const resource = useResource(loader, "album" + ':' + id)
  const album = resource.data?.album
  useEffect(() => { if (album) setLiked(album.liked ?? false) }, [album])
  const toggleLike = async () => { if (!album) return; if (status !== 'authenticated') { Alert.alert('请先登录', '登录后即可收藏专辑。', [{ text: '取消' }, { text: '登录', onPress: () => router.push('/(auth)/login' as never) }]); return } if (busy) return; const next = !liked; setBusy(true); setLiked(next); try { const result = await easMusicApi.albumLike(album.id, next); setLiked(result.liked); resource.reload() } catch (cause) { setLiked(!next); Alert.alert('操作未完成', getUserFacingErrorMessage(cause, '请稍后重试。')) } finally { setBusy(false) } }
  return <Page title="专辑详情" subtitle={album?.artist}><ScrollView contentContainerStyle={styles.content}><ResultState resource={resource}>{({ album: item }) => <>
    <RemoteImage uri={item.coverUrl} label={item.name} style={styles.heroCover} />
    <Text style={[styles.heroTitle, { color: theme.colors.text }]}>{item.name}</Text><Text style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{item.artist} · {item.releaseYear}{item.language ? ` · ${item.language}` : ''}</Text>
    {item.description || item.story ? <Text style={[styles.body, { color: theme.colors.text }]}>{item.description || item.story}</Text> : null}
    <View style={styles.actionGrid}><Pressable accessibilityRole="button" disabled={busy} onPress={() => void toggleLike()} style={styles.inlineAction}><Text style={styles.link}>{liked ? '♥ 已收藏' : '♡ 收藏专辑'}</Text></Pressable><GlobalShareButton target={{ kind: 'musicAlbum', albumId: item.id, title: item.name, summary: item.description, imageUrl: item.coverUrl }} /></View>
    <Section title={`曲目${item.songs?.length ? ` · ${item.songs.length}` : ''}`}>{item.songs?.length ? item.songs.map((song) => <SongRow key={song.id} song={song} queue={item.songs} onPress={() => router.push(`/easmusic/song/${encodeURIComponent(song.id)}` as never)} />) : <EmptyView message="暂时没有公开曲目" />}</Section>
    <EasMusicRatingPanel target="album" targetId={item.id} />
  </>}</ResultState></ScrollView></Page>
}

export function EasMusicSongScreen() {
  const theme = useAppTheme(); const id = useIdParam('songId'); const router = useRouter(); const { status } = useAuth(); const player = useEasMusicPlayer(); const [liked, setLiked] = useState(false); const [busy, setBusy] = useState(false)
  const loader = useCallback(() => easMusicApi.song(id), [id]); const resource = useResource(loader, "song" + ':' + id); const song = resource.data?.song
  useEffect(() => { if (song) setLiked(song.liked ?? false) }, [song])
  const toggleLike = async () => { if (!song) return; if (status !== 'authenticated') { Alert.alert('请先登录', '登录后即可收藏歌曲。', [{ text: '取消' }, { text: '登录', onPress: () => router.push('/(auth)/login' as never) }]); return } if (busy) return; const next = !liked; setLiked(next); setBusy(true); try { setLiked((await easMusicApi.songLike(song.id, next)).liked); resource.reload() } catch (cause) { setLiked(!next); Alert.alert('操作未完成', getUserFacingErrorMessage(cause, '请稍后重试。')) } finally { setBusy(false) } }
  const share = song ? { kind: 'musicSong' as const, songId: song.id, title: song.title, artist: song.artist, summary: song.description, imageUrl: song.coverUrl } : null
  return <Page title="歌曲详情" subtitle={song?.artist} actions={share ? <GlobalShareButton target={share} /> : null}><ScrollView contentContainerStyle={styles.content}><ResultState resource={resource}>{({ song: item }) => <>
    <RemoteImage uri={item.coverUrl || item.album?.coverUrl} label={item.title} style={styles.heroCover} /><Text style={[styles.heroTitle, { color: theme.colors.text }]}>{item.title}</Text><Text style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{item.artist}{item.album?.name ? ` · ${item.album.name}` : ''}{item.releaseYear ? ` · ${item.releaseYear}` : ''}</Text>
    <View style={styles.actionGrid}><LinkButton label={musicPlaybackActionLabel(item, true)} onPress={() => void player.play(item)} /><Pressable accessibilityRole="button" disabled={busy} onPress={() => void toggleLike()} style={styles.inlineAction}><Text style={styles.link}>{liked ? '♥ 已收藏' : '♡ 收藏歌曲'} · {item.likeCount || 0}</Text></Pressable></View>
    {player.error ? <Text style={styles.inlineError}>{player.error}</Text> : null}
    <Section title="歌曲信息">{[["专辑", item.album?.name], ["作曲", item.composer], ["作词", item.lyricist], ["编曲", item.arranger], ["制作", item.producer], ["语言", item.language], ["风格", item.tags?.join('、')]].filter(([, value]) => Boolean(value)).map(([label, value]) => <Text key={label} style={[styles.body, { color: theme.colors.text }]}>{label}：{value}</Text>)}{item.story || item.description ? <Text style={[styles.body, { color: theme.colors.text }]}>{item.story || item.description}</Text> : null}</Section>
    {item.lyrics ? <Section title="歌词"><Text selectable style={[styles.lyrics, { color: theme.colors.text }]}>{item.lyrics}</Text></Section> : null}
    <EasMusicRatingPanel target="song" targetId={item.id} />
    <LinkButton label="查看歌曲榜单" muted onPress={() => router.push('/easmusic/ratings?target=song' as never)} />
  </>}</ResultState></ScrollView></Page>
}

function TourRow({ tour, onPress }: { tour: EasMusicTour; onPress: () => void }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.tourRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>{tour.posterUrl ? <RemoteImage uri={tour.posterUrl} label={tour.name} style={styles.tourCover} /> : null}<View style={styles.flex}><Text style={[styles.rowTitle, { color: theme.colors.text }]}>{tour.name}</Text>{tour.subtitle ? <Text style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{tour.subtitle}</Text> : null}<Text style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{tour.startDate ? new Date(tour.startDate).toLocaleDateString() : ''}{tour.endDate ? ` – ${new Date(tour.endDate).toLocaleDateString()}` : ''} · {tour.concertCount || 0} 场</Text></View></Pressable>
}

export function EasMusicLiveScreen() {
  const router = useRouter(); const loader = useCallback(() => easMusicApi.live(), []); const resource = useResource(loader, 'live')
  return <Page title="现场" subtitle="巡演与演出场次"><ScrollView contentContainerStyle={styles.content}><ResultState resource={resource}>{(data) => <>
    <Section title="巡演">{data.tours.length ? data.tours.map((tour) => <TourRow key={tour.id} tour={tour} onPress={() => router.push(`/easmusic/tour/${encodeURIComponent(tour.id)}` as never)} />) : <EmptyView message="暂时没有公开巡演" />}</Section>
    <Section title="演出场次">{data.concerts.length ? data.concerts.map((concert) => <ConcertRow key={concert.id} concert={concert} onPress={() => router.push(`/easmusic/concert/${encodeURIComponent(concert.id)}` as never)} />) : <EmptyView message="暂时没有公开场次" />}</Section>
    <LinkButton label="我的现场记录" muted onPress={() => router.push('/easmusic/my-live' as never)} />
  </>}</ResultState></ScrollView></Page>
}

export function EasMusicTourScreen() {
  const id = useIdParam('tourId'); const router = useRouter(); const params = useLocalSearchParams<{ city?: string }>(); const city = Array.isArray(params.city) ? params.city[0] : params.city
  const loader = useCallback(() => city ? easMusicApi.tour(id, { city }) : easMusicApi.tour(id), [city, id]); const resource = useResource(loader, JSON.stringify(['tour',id,city||'']))
  return <Page title="巡演详情" subtitle={resource.data?.tour.name} actions={resource.data ? <GlobalShareButton target={{ kind: 'musicTour', tourId: id, title: resource.data.tour.name, summary: resource.data.tour.subtitle || resource.data.tour.description, imageUrl: resource.data.tour.posterUrl }} /> : null}><ScrollView contentContainerStyle={styles.content}><ResultState resource={resource}>{(data) => <>
    {data.tour.posterUrl ? <RemoteImage uri={data.tour.posterUrl} label={data.tour.name} style={styles.heroCover} /> : null}<Text style={styles.heroTitle}>{data.tour.name}</Text>{data.tour.description ? <Text style={styles.body}>{data.tour.description}</Text> : null}
    <Section title="按城市查看"><LinkButton label={city ? `当前：${city} · 查看全部城市` : '查看巡演城市'} muted onPress={() => router.push(`/easmusic/tour/${encodeURIComponent(id)}/cities` as never)} /></Section>
    <Section title={city ? `${city} 场次` : '全部场次'}>{data.concerts.length ? data.concerts.map((concert) => <ConcertRow key={concert.id} concert={concert} tourName={data.tour.name} onPress={() => router.push(`/easmusic/concert/${encodeURIComponent(concert.id)}` as never)} />) : <EmptyView message="该城市暂时没有公开场次" />}</Section>
  </>}</ResultState></ScrollView></Page>
}

export function EasMusicTourCitiesScreen() {
  const id = useIdParam('tourId'); const router = useRouter(); const loader = useCallback(() => easMusicApi.tourCities(id), [id]); const resource = useResource(loader, "tour-cities" + ':' + id)
  return <Page title="巡演城市"><ScrollView contentContainerStyle={styles.content}><ResultState resource={resource}>{(data) => <>{data.cities.length ? data.cities.map((city) => <View key={city.city} style={styles.cityRow}><View style={styles.flex}><Text style={styles.rowTitle}>{city.city}</Text><Text style={styles.rowMeta}>{city.firstDate} – {city.lastDate} · {city.count} 场</Text></View><LinkButton label="查看" onPress={() => router.push(`/easmusic/tour/${encodeURIComponent(id)}?city=${encodeURIComponent(city.city)}` as never)} /></View>) : <EmptyView message="暂时没有巡演城市" />}</>}</ResultState></ScrollView></Page>
}

export function EasMusicConcertScreen() {
  const id = useIdParam('concertId'); const router = useRouter(); const { status } = useAuth(); const [attendance, setAttendance] = useState<Awaited<ReturnType<typeof easMusicApi.attendance>>['attendance']>(null); const [seatInfo, setSeatInfo] = useState(''); const [mood, setMood] = useState(''); const [note, setNote] = useState(''); const [isPublic, setIsPublic] = useState(false); const [saving, setSaving] = useState(false); const [attendanceError, setAttendanceError] = useState<string | null>(null)
  const loader = useCallback(() => easMusicApi.concert(id), [id]); const resource = useResource(loader, "concert" + ':' + id); const concert = resource.data?.concert
  useEffect(() => { let active = true; if (status !== 'authenticated') { setAttendance(null); return } void easMusicApi.attendance(id).then((value) => { if (active) { setAttendance(value.attendance); setSeatInfo(value.attendance?.seatInfo || ''); setMood(value.attendance?.mood || ''); setNote(value.attendance?.note || ''); setIsPublic(value.attendance?.isPublic || false) } }).catch((cause: unknown) => { if (active) setAttendanceError(getUserFacingErrorMessage(cause, '现场记录暂时无法加载。')) }); return () => { active = false } }, [id, status])
  const save = async () => { if (status !== 'authenticated') { Alert.alert('请先登录', '登录后即可记录这场演出。', [{ text: '取消' }, { text: '登录', onPress: () => router.push('/(auth)/login' as never) }]); return } setSaving(true); setAttendanceError(null); try { const saved = await easMusicApi.saveAttendance(id, { seatInfo, mood, note, isPublic }, attendance?.updatedAt); setAttendance(saved.attendance); Alert.alert('已保存', attendance ? '现场记录已更新。' : '演出已加入我的现场。') } catch (cause) { setAttendanceError(getUserFacingErrorMessage(cause, '现场记录未能保存，请稍后重试。')) } finally { setSaving(false) } }
  const remove = () => Alert.alert('删除现场记录？', '此操作会移除你的这条观演记录。', [{ text: '取消' }, { text: '删除', style: 'destructive', onPress: async () => { try { await easMusicApi.removeAttendance(id); setAttendance(null); setSeatInfo(''); setMood(''); setNote('') } catch (cause) { setAttendanceError(getUserFacingErrorMessage(cause, '暂时无法删除，请稍后重试。')) } } }])
  return <Page title="演出详情" subtitle={concert?.city} actions={concert ? <GlobalShareButton target={{ kind: 'musicConcert', concertId: id, title: concert.title, summary: `${concert.city} · ${new Date(concert.concertDate).toLocaleDateString()}`, imageUrl: concert.resolvedPosterUrl || concert.posterUrl }} /> : null}><ScrollView contentContainerStyle={styles.content}><ResultState resource={resource}>{({ concert: item }) => <>
    {item.resolvedPosterUrl || item.posterUrl ? <RemoteImage uri={item.resolvedPosterUrl || item.posterUrl} label={item.title} style={styles.heroCover} /> : null}<Text style={styles.heroTitle}>{item.title}</Text><Text style={styles.body}>{item.city}{item.venue ? ` · ${item.venue}` : ''} · {new Date(item.concertDate).toLocaleString()}</Text>{getConcertRowTourName(item.tour) ? <Text style={styles.rowMeta}>{getConcertRowTourName(item.tour)}</Text> : null}{item.description ? <Text style={styles.body}>{item.description}</Text> : null}
    <Section title="演出曲目">{item.setlist.length ? item.setlist.map((entry) => <Text key={entry.id} style={styles.body}>{entry.position}. {entry.displayName}{entry.note ? ` · ${entry.note}` : ''}</Text>) : <EmptyView message="暂时没有曲目单" />}</Section>
    {item.highlights.length ? <Section title="现场亮点">{item.highlights.map((highlight) => <View key={highlight.id} style={styles.comment}><Text style={styles.rowTitle}>{highlight.title}</Text><Text style={styles.body}>{highlight.content}</Text></View>)}</Section> : null}
    <Section title={attendance ? '我的观演记录' : '加入我的现场'}>{attendanceError ? <Text style={styles.inlineError}>{attendanceError}</Text> : null}<Field label="座位信息" value={seatInfo} onChangeText={setSeatInfo} placeholder="可选" /><Field label="当时心情" value={mood} onChangeText={setMood} placeholder="可选" /><Field label="现场记录" value={note} onChangeText={setNote} placeholder="写下你的现场回忆" multiline /><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: isPublic }} onPress={() => setIsPublic((value) => !value)} style={styles.inlineAction}><Text style={styles.link}>{isPublic ? '☑ 公开这条记录' : '□ 仅自己可见'}</Text></Pressable><LinkButton label={saving ? '保存中…' : attendance ? '保存修改' : '加入我的现场'} onPress={() => void save()} />{attendance ? <Pressable accessibilityRole="button" onPress={remove} style={styles.dangerButton}><Text style={styles.dangerText}>删除现场记录</Text></Pressable> : null}</Section>
  </>}</ResultState></ScrollView></Page>
}

function Field({ label, value, onChangeText, placeholder, multiline = false }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; multiline?: boolean }) {
  const theme = useAppTheme(); return <View style={styles.field}><Text style={[styles.fieldLabel, { color: theme.colors.text }]}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={theme.colors.textMuted} multiline={multiline} style={[styles.input, multiline && styles.multiline, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} /></View>
}

export function EasMusicReviewsScreen() {
  const router = useRouter(); const [page, setPage] = useState(1); const [items, setItems] = useState<EasMusicReview[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null); const [hasMore, setHasMore] = useState(true)
  const load = useCallback(async (target = 1, append = false) => { setLoading(true); setError(null); try { const response = await easMusicApi.editorialReviews(target); setItems((current) => append ? [...current, ...response.reviews] : response.reviews); setPage(target); setHasMore(target < response.totalPages) } catch (cause) { setError(getUserFacingErrorMessage(cause, '专辑鉴赏暂时无法加载。')) } finally { setLoading(false) } }, [])
  useEffect(() => { void load() }, [load])
  return <Page title="专辑鉴赏"><ScrollView contentContainerStyle={styles.content}>{error ? <ErrorView message={error} onRetry={() => void load(page)} /> : null}{items.map((review) => <ReviewRow key={review.id} review={review} onPress={() => router.push(`/easmusic/review/${encodeURIComponent(review.id)}` as never)} />)}{!items.length && !loading && !error ? <EmptyView message="暂时没有专辑鉴赏" /> : null}{loading ? <Loading /> : null}{hasMore && !loading ? <LinkButton label="加载更多" muted onPress={() => void load(page + 1, true)} /> : null}</ScrollView></Page>
}

export function EasMusicReviewScreen() {
  const id = useIdParam('reviewId'); const router = useRouter(); const { status } = useAuth(); const loader = useCallback(() => easMusicApi.editorialReview(id), [id]); const resource = useResource(loader, "review" + ':' + id); const review = resource.data?.review; const [liked, setLiked] = useState(false); const [favorited, setFavorited] = useState(false); const [busy, setBusy] = useState(false)
  useEffect(() => { if (review) { setLiked(review.liked ?? false); setFavorited(review.favorited ?? false) } }, [review])
  const interact = async (action: 'like' | 'favorite') => { if (!review) return; if (status !== 'authenticated') { Alert.alert('请先登录', '登录后即可参与互动。', [{ text: '取消' }, { text: '登录', onPress: () => router.push('/(auth)/login' as never) }]); return } if (busy) return; setBusy(true); try { const value = await easMusicApi.editorialInteraction(review.id, action); setLiked(value.liked); setFavorited(value.favorited); resource.reload() } catch (cause) { Alert.alert('操作未完成', getUserFacingErrorMessage(cause, '请稍后重试。')) } finally { setBusy(false) } }
  return <Page title="专辑鉴赏" subtitle={review?.album.name} actions={review ? <GlobalShareButton target={{ kind: 'musicReview', reviewId: review.id, title: review.title, summary: review.content, imageUrl: review.coverUrl || review.album.coverUrl }} /> : null}><ScrollView contentContainerStyle={styles.content}><ResultState resource={resource}>{({ review: item }) => <>
    <RemoteImage uri={item.coverUrl || item.album.coverUrl} label={item.title} style={styles.heroCover} /><Text style={styles.heroTitle}>{item.title}</Text><Text style={styles.rowMeta}>{item.author?.nickname || 'EasMusic'} · {item.album.name} · {item.album.releaseYear}</Text><Text style={styles.body}>{item.content}</Text>
    {item.images?.map((image, index) => <RemoteImage key={`${index}-${image}`} uri={image} label={`${item.title}图片`} style={styles.reviewImage} />)}
    <View style={styles.actionGrid}><Pressable accessibilityRole="button" onPress={() => void interact('like')}><Text style={styles.link}>{liked ? '♥ 已喜欢' : '♡ 喜欢'} · {item.likeCount}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void interact('favorite')}><Text style={styles.link}>{favorited ? '★ 已收藏' : '☆ 收藏'} · {item.favoriteCount}</Text></Pressable></View>
    <LinkButton label="查看专辑" muted onPress={() => router.push(`/easmusic/album/${encodeURIComponent(item.album.id)}` as never)} />
  </>}</ResultState></ScrollView></Page>
}

export function EasMusicRatingsScreen() {
  const theme = useAppTheme(); const params = useLocalSearchParams<{ target?: string; id?: string }>(); const target = params.target === 'album' ? 'album' : 'song'; const id = Array.isArray(params.id) ? params.id[0] : params.id; const router = useRouter(); const [query, setQuery] = useState(''); const [items, setItems] = useState<EasMusicRatingItem[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null); const [page, setPage] = useState(1); const [hasMore, setHasMore] = useState(false)
  const load = useCallback(async (next = 1, append = false) => { setLoading(true); setError(null); try { const result = await easMusicApi.ratingRanking(target, next, query); setItems((current) => append ? [...current, ...result.items] : result.items); setPage(next); setHasMore(result.hasMore) } catch (cause) { setError(getUserFacingErrorMessage(cause, '榜单暂时无法加载。')) } finally { setLoading(false) } }, [query, target])
  useEffect(() => { void load() }, [load])
  const open = (item: EasMusicRatingItem) => router.push(`/easmusic/${item.target}/${encodeURIComponent(item.id)}` as never)
  return <Page title={target === 'song' ? '歌曲评分' : '专辑评分'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}><View style={styles.searchRow}><TextInput value={query} onChangeText={setQuery} placeholder="筛选名称" style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]} /><LinkButton label="查找" onPress={() => void load()} /></View><LinkButton label="我的个人榜单" muted onPress={() => router.push(`/easmusic/ranking?target=${target}` as never)} />{error ? <ErrorView message={error} onRetry={() => void load(page)} /> : null}{items.map((item) => <Pressable key={`${item.target}:${item.id}`} onPress={() => open(item)} style={styles.rankingRow}><RemoteImage uri={item.coverUrl || item.fallbackCoverUrl} label={item.title} style={styles.songCover} /><View style={styles.flex}><Text style={styles.rowTitle}>{item.title}</Text><Text style={styles.rowMeta}>{item.artist || item.albumName} · {item.releaseYear}</Text><Text style={styles.rowMeta}>平均 {item.averageScore.toFixed(1)} · {item.ratingCount} 人评分</Text></View></Pressable>)}{!items.length && !loading && !error ? <EmptyView message="暂无评分内容" /> : null}{loading ? <Loading /> : null}{hasMore && !loading ? <LinkButton label="加载更多" muted onPress={() => void load(page + 1, true)} /> : null}{id ? <LinkButton label="返回详情" muted onPress={() => router.back()} /> : null}</ScrollView></Page>
}

export function EasMusicMyRatingsScreen() {
  const { status } = useAuth(); const router = useRouter(); const [items, setItems] = useState<{ id: string; targetId: string; target: 'song' | 'album'; title: string; albumName: string | null; releaseYear: number; languageLabel: string; score: number; createdAt: string; review: { id: string; content: string } | null }[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => { setLoading(true); setError(null); try { const result = await easMusicApi.myRatings(); setItems(result.items) } catch (cause) { setError(getUserFacingErrorMessage(cause, '个人评分暂时无法加载。')) } finally { setLoading(false) } }, [])
  useEffect(() => { if (status === 'authenticated') void load(); else setLoading(false) }, [load, status])
  return <Page title="我的评分"><ScrollView contentContainerStyle={styles.content}>{status !== 'authenticated' ? <SignInPrompt /> : null}{error ? <ErrorView message={error} onRetry={() => void load()} /> : null}{items.map((item) => <Pressable key={item.id} onPress={() => router.push(`/easmusic/${item.target}/${encodeURIComponent(item.targetId)}` as never)} style={styles.rankingRow}><View style={styles.flex}><Text style={styles.rowTitle}>{item.title}</Text><Text style={styles.rowMeta}>{item.albumName || item.languageLabel} · {item.releaseYear}</Text>{item.review ? <Text numberOfLines={2} style={styles.body}>{item.review.content}</Text> : null}</View><Text style={styles.score}>{item.score}/10</Text></Pressable>)}{!items.length && !loading && status === 'authenticated' ? <EmptyView message="你还没有提交评分" /> : null}{loading ? <Loading /> : null}</ScrollView></Page>
}

function SignInPrompt() { const router = useRouter(); return <View style={styles.signIn}><Text style={styles.body}>登录后使用收藏、评分和个人记录。</Text><LinkButton label="登录" onPress={() => router.push('/(auth)/login' as never)} /></View> }

export function EasMusicMyLiveScreen() {
  const { status } = useAuth(); const router = useRouter(); const [records, setRecords] = useState<Awaited<ReturnType<typeof easMusicApi.myConcerts>>['records']>([]); const [songs, setSongs] = useState<Awaited<ReturnType<typeof easMusicApi.mySongs>>['songs']>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => { setLoading(true); setError(null); try { const [mine, atlas] = await Promise.all([easMusicApi.myConcerts(), easMusicApi.mySongs()]); setRecords(mine.records); setSongs(atlas.songs) } catch (cause) { setError(getUserFacingErrorMessage(cause, '我的现场暂时无法加载。')) } finally { setLoading(false) } }, [])
  useEffect(() => { if (status === 'authenticated') void load(); else setLoading(false) }, [load, status])
  return <Page title="我的现场" subtitle="观演记录与曲目图谱"><ScrollView contentContainerStyle={styles.content}>{status !== 'authenticated' ? <SignInPrompt /> : null}{error ? <ErrorView message={error} onRetry={() => void load()} /> : null}{records.map((record) => <View key={record.id}>{record.concert ? <ConcertRow concert={record.concert} onPress={() => router.push(`/easmusic/concert/${encodeURIComponent(record.concertId)}` as never)} /> : null}<EasMusicLivePhotosSection attendanceId={record.id} /></View>)}{!records.length && !loading && status === 'authenticated' ? <EmptyView message="还没有观演记录" /> : null}<Section title="现场曲目图谱">{songs.map((song) => <View key={song.id} style={styles.songRow}><View style={styles.flex}><Text style={styles.rowTitle}>{song.title}</Text><Text style={styles.rowMeta}>{song.concertCount} 场现场 · {song.listenCount} 次记录</Text></View></View>)}{!songs.length && !loading ? <EmptyView message="暂时没有曲目记录" /> : null}</Section>{loading ? <Loading /> : null}</ScrollView></Page>
}

export function EasMusicRankingScreen() {
  const params = useLocalSearchParams<{ target?: string }>(); const target = params.target === 'album' ? 'album' : 'song'; const router = useRouter(); const { status } = useAuth(); const [data, setData] = useState<Awaited<ReturnType<typeof easMusicApi.personalRanking>> | null>(null); const [options, setOptions] = useState<Awaited<ReturnType<typeof easMusicApi.rankingOptions>>['items']>([]); const [query, setQuery] = useState(''); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false)
  const load = useCallback(async () => { setError(null); try { setData(await easMusicApi.personalRanking(target)) } catch (cause) { setError(getUserFacingErrorMessage(cause, '个人榜单暂时无法加载。')) } }, [target])
  useEffect(() => { if (status === 'authenticated') void load() }, [load, status])
  const searchOptions = async () => { try { setOptions((await easMusicApi.rankingOptions(target, query)).items) } catch (cause) { setError(getUserFacingErrorMessage(cause, '暂时无法搜索榜单内容。')) } }
  const add = async (targetId: string) => { setBusy(true); try { setData(await easMusicApi.addRankingItem(target, targetId)); setOptions([]) } catch (cause) { setError(getUserFacingErrorMessage(cause, '暂时无法添加，请稍后重试。')) } finally { setBusy(false) } }
  const remove = async (itemId: string) => { setBusy(true); try { await easMusicApi.removeRankingItem(itemId); await load() } catch (cause) { setError(getUserFacingErrorMessage(cause, '暂时无法移除，请稍后重试。')) } finally { setBusy(false) } }
  const saveNote = async (itemId: string, note: string | null) => { setBusy(true); try { setData(await easMusicApi.updateRankingNote(itemId, note)) } catch (cause) { setError(getUserFacingErrorMessage(cause, '暂时无法保存备注，请稍后重试。')) } finally { setBusy(false) } }
  const move = async (index: number, offset: -1 | 1) => { if (!data) return; const nextIndex = index + offset; if (nextIndex < 0 || nextIndex >= data.items.length) return; const items = [...data.items]; [items[index], items[nextIndex]] = [items[nextIndex], items[index]]; setBusy(true); try { setData(await easMusicApi.reorderRanking(data, items)) } catch (cause) { setError(getUserFacingErrorMessage(cause, '暂时无法保存榜单顺序，请刷新后重试。')) } finally { setBusy(false) } }
  return <Page title={target === 'song' ? '我的歌曲榜单' : '我的专辑榜单'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>{status !== 'authenticated' ? <SignInPrompt /> : null}{error ? <ErrorView message={error} onRetry={() => void load()} /> : null}<View style={styles.searchRow}><TextInput value={query} onChangeText={setQuery} placeholder="搜索并添加" style={styles.input} /><LinkButton label="搜索" onPress={() => void searchOptions()} /></View>{options.map((option) => <Pressable key={option.id} disabled={busy} onPress={() => void add(option.id)} style={styles.rankingRow}><Text style={styles.flex}>{option.title} · {option.artist || option.albumName}</Text><Text style={styles.link}>添加</Text></Pressable>)}{data?.items.map((item, index) => <View key={item.id} style={{ gap: 8 }}><View style={styles.rankingRow}><View style={styles.flex}><Text style={styles.rowTitle}>{item.position}. {item.title}</Text><Text style={styles.rowMeta}>{item.artist || item.albumName}</Text></View><Pressable accessibilityRole="button" disabled={busy || index === 0} onPress={() => void move(index, -1)}><Text style={styles.link}>上移</Text></Pressable><Pressable accessibilityRole="button" disabled={busy || index === data.items.length - 1} onPress={() => void move(index, 1)}><Text style={styles.link}>下移</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => void remove(item.id)}><Text style={styles.dangerText}>移除</Text></Pressable></View><TextInput defaultValue={item.note || ''} placeholder="添加个人备注" style={styles.input} onEndEditing={(event) => { const note = event.nativeEvent.text.trim() || null; if (note !== item.note) void saveNote(item.id, note) }} returnKeyType="done" /><View style={styles.actionGrid}><LinkButton label={`公开评价 ${item.publicCommentCount}`} muted onPress={() => router.push(`/easmusic/comments/${target}?targetId=${encodeURIComponent(item.targetId)}` as never)} /></View></View>)}{data && !data.items.length ? <EmptyView message="榜单还没有内容" /> : null}</ScrollView></Page>
}

export function EasMusicPublicCommentsScreen() {
  const theme = useAppTheme(); const params = useLocalSearchParams<{ target?: string; targetId?: string }>(); const target = params.target === 'album' ? 'album' : 'song'; const targetId = Array.isArray(params.targetId) ? params.targetId[0] || '' : params.targetId || ''
  const [page, setPage] = useState(1); const [items, setItems] = useState<Awaited<ReturnType<typeof easMusicApi.publicComments>>['items']>([]); const [hasMore, setHasMore] = useState(false); const [sort, setSort] = useState<'latest' | 'hot'>('latest'); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null)
  const load = useCallback(async (nextPage = 1, append = false) => { if (!targetId) { setError('暂时无法打开该页面。'); setLoading(false); return } setLoading(true); setError(null); try { const result = await easMusicApi.publicComments(target, targetId, nextPage, sort); setItems((current) => append ? [...current, ...result.items] : result.items); setPage(result.page); setHasMore(result.hasMore) } catch (cause) { setError(getUserFacingErrorMessage(cause, '评价暂时无法加载，请稍后重试。')) } finally { setLoading(false) } }, [sort, target, targetId])
  useEffect(() => { void load() }, [load])
  return <Page title="公开评价"><ScrollView contentContainerStyle={styles.content}><View style={styles.actionGrid}><LinkButton label={sort === 'latest' ? '最新' : '按时间'} muted onPress={() => setSort('latest')} /><LinkButton label={sort === 'hot' ? '最受欢迎' : '按喜欢数'} muted onPress={() => setSort('hot')} /></View>{error ? <ErrorView message={error} onRetry={() => void load()} /> : null}{items.map((item) => <View key={item.id} style={styles.comment}><Text style={[styles.commentAuthor, { color: theme.colors.text }]}>{item.author.name} · UID {String(item.author.uid).padStart(5, '0')}</Text><Text style={[styles.body, { color: theme.colors.text }]}>{item.content}</Text><Text style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{new Date(item.createdAt).toLocaleDateString()}</Text></View>)}{!items.length && !loading && !error ? <EmptyView message="还没有公开评价" /> : null}{loading ? <Loading /> : null}{hasMore && !loading ? <LinkButton label="加载更多" muted onPress={() => void load(page + 1, true)} /> : null}</ScrollView></Page>
}

const styles = StyleSheet.create({
  musicHome:{paddingHorizontal:16,paddingTop:12,paddingBottom:28,gap:12}, musicSearch:{minHeight:44,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:10,borderRadius:8}, musicNavigation:{flexDirection:'row',flexWrap:'wrap',borderWidth:StyleSheet.hairlineWidth,borderRadius:10,paddingVertical:5},musicNavItem:{width:'20%',minHeight:66,alignItems:'center',justifyContent:'center',paddingHorizontal:3,gap:5},musicNavLabel:{fontSize:10,fontWeight:'600'},
  content: { padding: 16, paddingBottom: 28, gap: 12 }, header: { minHeight: 60, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center' }, back: { minWidth: 66, minHeight: 44, justifyContent: 'center' }, headerTitle: { flex: 1, minWidth: 0, alignItems: 'center' }, pageTitle: { fontSize: 17, fontWeight: '700' }, pageSubtitle: { fontSize: 11, marginTop: 3 }, headerActions: { minWidth: 42, alignItems: 'flex-end' }, headerAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, section: { marginTop: 14, gap: 9 }, sectionHeading: { minHeight: 35, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sectionTitle: { fontSize: 18, fontWeight: '700' }, actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }, linkButton: { minHeight: 42, minWidth: 82, borderRadius: 7, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' }, linkText: { fontSize: 13, fontWeight: '700' }, link: { color: '#287DB6', fontSize: 14, fontWeight: '600' }, albumRow: { minHeight: 92, borderWidth: 1, borderRadius: 8, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 12 }, albumCover: { width: 70, height: 70, borderRadius: 5 }, flex: { flex: 1, minWidth: 0 }, rowTitle: { fontSize: 15, fontWeight: '700' }, rowMeta: { fontSize: 12, lineHeight: 18, marginTop: 4 }, songRow: { minHeight: 62, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 7, flexDirection: 'row', alignItems: 'center' }, songMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }, songCover: { width: 48, height: 48, borderRadius: 4 }, play: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }, reviewRow: { minHeight: 94, borderWidth: 1, borderRadius: 8, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 11 }, reviewCover: { width: 74, height: 74, borderRadius: 5 }, concertRow: { minHeight: 76, borderWidth: 1, borderRadius: 8, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 10 }, concertCover: { width: 72, height: 72, borderRadius: 5 }, tourRow: { minHeight: 78, borderWidth: 1, borderRadius: 8, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 10 }, tourCover: { width: 74, height: 74, borderRadius: 5 }, heroCover: { width: '100%', aspectRatio: 1, borderRadius: 10, marginBottom: 10 }, heroTitle: { fontSize: 24, fontWeight: '800', marginTop: 8 }, body: { fontSize: 14, lineHeight: 22, marginTop: 8 }, lyrics: { fontSize: 14, lineHeight: 24 }, searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' }, input: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: 7, paddingHorizontal: 12 }, multiline: { minHeight: 96, textAlignVertical: 'top', paddingTop: 10 }, inlineAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }, loading: { minHeight: 90, alignItems: 'center', justifyContent: 'center', gap: 8 }, loadingText: { fontSize: 13 }, inlineError: { color: '#B42318', fontSize: 13, marginVertical: 8 }, ratingInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }, scoreInput: { width: 74, height: 44, borderWidth: 1, borderRadius: 6, textAlign: 'center' }, comment: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth }, commentAuthor: { fontSize: 13, fontWeight: '700' }, reviewImage: { width: '100%', aspectRatio: 1.2, borderRadius: 8, marginTop: 8 }, field: { marginTop: 10, gap: 5 }, fieldLabel: { fontSize: 13, fontWeight: '600' }, dangerButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 5 }, dangerText: { color: '#B42318', fontWeight: '700' }, cityRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth }, rankingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth }, score: { fontSize: 16, fontWeight: '800', color: '#287DB6' }, signIn: { paddingVertical: 22, gap: 12 },
})
