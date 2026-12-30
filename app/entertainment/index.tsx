import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useRouter } from 'expo-router'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

type GameKind = 'shun' | 'listen' | 'mistakes' | 'rankings'

function GameIcon({ kind, color, size = 42 }: { kind: GameKind; color: string; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityElementsHidden>
    {kind === 'shun' ? <>
      <Circle cx={24} cy={24} r={16} stroke={color} strokeWidth={2.5} fill="none" />
      <Circle cx={24} cy={24} r={11} stroke={color} strokeWidth={1.5} fill="none" opacity={0.55} />
      <Path d="M24 15v18m-5-13 5-5 5 5m-10 8 5 5 5-5" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="m38 9 1.5 3.5L43 14l-3.5 1.5L38 19l-1.5-3.5L33 14l3.5-1.5z" fill={color} />
    </> : kind === 'listen' ? <>
      <Path d="M8 26v-5a16 16 0 0 1 32 0v5" stroke={color} strokeWidth={3} strokeLinecap="round" fill="none" />
      <Rect x={7} y={24} rx={4} width={8} height={14} fill={color} />
      <Rect x={33} y={24} rx={4} width={8} height={14} fill={color} />
      <Path d="M22 16v19m-5-11v4m10-9v12" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    </> : kind === 'mistakes' ? <>
      <Rect x={10} y={7} width={28} height={34} rx={5} fill="none" stroke={color} strokeWidth={2.5} />
      <Path d="M17 15h14m-14 6h9m-9 6h14m-14 6h9" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={34} cy={34} r={7} fill={color} />
      <Path d="M31.5 34h5m-2.5-2.5v5" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" />
    </> : <>
      <Rect x={6} y={26} width={10} height={15} rx={2} fill={color} opacity={0.58} />
      <Rect x={19} y={13} width={10} height={28} rx={2} fill={color} />
      <Rect x={32} y={21} width={10} height={20} rx={2} fill={color} opacity={0.78} />
      <Path d="m24 3 1.5 3.5 3.5.5-2.5 2.3.6 3.5L24 11l-3.1 1.8.6-3.5L19 7l3.5-.5z" fill={color} />
    </>}
  </Svg>
}

function GameTile({ kind, title, description, onPress }: { kind: GameKind; title: string; description: string; onPress: () => void }) {
  const theme = useAppTheme()
  const palette = kind === 'shun' ? { background: theme.isDark ? '#453721' : '#FBF1DD', ink: theme.isDark ? '#F1C27B' : '#97571D' }
    : { background: theme.isDark ? '#233C4A' : '#E5F1F8', ink: theme.isDark ? '#A5D8F2' : '#27749C' }
  return <Pressable accessibilityRole="button" accessibilityLabel={title + '，' + description} onPress={onPress} style={({ pressed }) => [styles.gameTile, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: pressed ? 0.80 : 1 }]}>
    <View style={[styles.gameArt, { backgroundColor: palette.background }]}><GameIcon kind={kind} color={palette.ink} size={48} /><Text style={[styles.gameTag, { color: palette.ink }]}>开始挑战 ›</Text></View>
    <Text style={[styles.gameTitle, { color: theme.colors.text }]}>{title}</Text>
    <Text style={[styles.gameDescription, { color: theme.colors.textMuted }]}>{description}</Text>
  </Pressable>
}

function HubLink({ kind, title, description, onPress }: { kind: GameKind; title: string; description: string; onPress: () => void }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" accessibilityLabel={title + '，' + description} onPress={onPress} style={({ pressed }) => [styles.hubLink, { opacity: pressed ? 0.72 : 1 }]}>
    <View style={[styles.linkIcon, { backgroundColor: theme.colors.accentSoft }]}><GameIcon kind={kind} color={theme.colors.accent} size={26} /></View>
    <View style={styles.linkCopy}><Text style={[styles.linkTitle, { color: theme.colors.text }]}>{title}</Text><Text style={[styles.linkDescription, { color: theme.colors.textMuted }]}>{description}</Text></View>
    <Text style={{ color: theme.colors.accent, fontSize: 21 }}>›</Text>
  </Pressable>
}

export default function EntertainmentHomeScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const { width } = useWindowDimensions()
  return <Screen edges={['bottom']}><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.heading}><Text style={[styles.kicker, { color: theme.colors.accent }]}>GAME CENTER</Text><Text style={[styles.headingTitle, { color: theme.colors.text }]}>今日玩什么？</Text></View>
    <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>游戏大厅</Text>
    <View style={[styles.gameGrid, width < 330 && styles.gameGridNarrow]}>
      <GameTile kind="shun" title="顺大师" description="顺一手，或找回你的挂号费" onPress={() => router.push('/shun-master')} />
      <GameTile kind="listen" title="听听" description="听前奏猜歌 · 四种难度" onPress={() => router.push('/entertainment/listen')} />
    </View>
    <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>我的游戏</Text>
    <View style={[styles.hubGroup, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <HubLink kind="mistakes" title="忘记歌词" description="重温你在听听中答错的歌" onPress={() => router.push('/entertainment/listen/mistakes')} />
      <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
      <HubLink kind="rankings" title="排行榜" description="听听榜 · 统一娱乐榜" onPress={() => router.push('/entertainment/rankings')} />
    </View>
    <View style={styles.comingSoonTitle}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>更多玩法</Text><Text style={[styles.comingSoonTag, { color: theme.colors.textMuted }]}>敬请期待</Text></View>
    <View style={[styles.comingSoon, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      {['想听', '粤语残片', '防不胜防', '1v1', '卧底巨星'].map((title) => <View key={title} accessibilityState={{ disabled: true }} style={[styles.upcomingChip, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{title}</Text></View>)}
    </View>
  </ScrollView></Screen>
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 28, gap: 10, maxWidth: 660, width: '100%', alignSelf: 'center' },
  heading: { marginBottom: 5, gap: 3 },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  headingTitle: { fontSize: 25, fontWeight: '800' },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  gameGrid: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  gameGridNarrow: { flexDirection: 'column' },
  gameTile: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 12, padding: 9, gap: 5 },
  gameArt: { minHeight: 102, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 8, alignItems: 'center', justifyContent: 'center', gap: 6 },
  gameTag: { fontSize: 10, fontWeight: '700' },
  gameTitle: { fontSize: 17, fontWeight: '800', paddingHorizontal: 3 },
  gameDescription: { fontSize: 12, lineHeight: 17, paddingHorizontal: 3, paddingBottom: 3 },
  hubGroup: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  hubLink: { flexDirection: 'row', alignItems: 'center', minHeight: 60, gap: 10, paddingHorizontal: 11, paddingVertical: 7 },
  linkIcon: { width: 38, height: 38, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
  linkCopy: { flex: 1, minWidth: 0, gap: 3 },
  linkTitle: { fontSize: 14, fontWeight: '700' },
  linkDescription: { fontSize: 11 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 59 },
  comingSoonTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  comingSoonTag: { fontSize: 11 },
  comingSoon: { borderWidth: 1, borderRadius: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 10 },
  upcomingChip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 5, paddingHorizontal: 10, paddingVertical: 6 },
})
