import { apiClient,getUserFacingErrorMessage } from '@/src/api/client'
import * as ImagePicker from 'expo-image-picker'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { env } from '@/src/config/env'
import { studioThumbnailSource } from '@/src/features/beethoven/core/studio-ownership'
import { useAppTheme } from '@/src/theme'
import { BeethovenSession, useBeethovenSession } from '@/src/features/beethoven/session'
import { readLocalBeethovenDraft, hasUnassignedLegacyBeethovenDraft, type LocalBeethovenDraft } from '@/src/features/beethoven/core/local-draft'
import { beethovenProjectApi, type StudioProjectSummary } from '@/src/features/beethoven/core/project-api'
import { normalizeBeadProjectData } from '@/src/features/beethoven/core/compat'
import { StudioAction } from '@/src/features/beethoven/StudioCommunity'
import Svg, { Circle, Path, Rect } from 'react-native-svg'

function MiniPattern({ draft }: { draft: LocalBeethovenDraft }) {
  const theme = useAppTheme()
  const { pattern } = draft.data
  return (
    <View style={[styles.miniPattern, { backgroundColor: theme.colors.surfaceMuted }]}>
      <View style={styles.miniGrid}>
        {pattern.cells.slice(0, Math.min(pattern.width * pattern.height, 49)).map((cell, index) => (
          <View key={index} style={{ width: '14.28%', aspectRatio: 1, backgroundColor: cell < 0 ? '#F2F4F7' : pattern.palette[cell]?.hex || '#F2F4F7' }} />
        ))}
      </View>
    </View>
  )
}

function ProjectCard({ project, onPress,cacheScope }: { project: StudioProjectSummary; onPress: () => void;cacheScope:string }) {
  const theme = useAppTheme()
  const imageSource=studioThumbnailSource(project.thumbnailUrl,project.id,env.apiBaseUrl,cacheScope,apiClient.getAccessToken(),apiClient.getProtectedMediaHeaders())
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={'继续编辑：' + project.title} onPress={onPress} style={({ pressed }) => [styles.projectCard, { backgroundColor: theme.colors.surface, opacity: pressed ? 0.78 : 1 }]}>
      {imageSource ? <Image key={cacheScope+imageSource.uri} source={imageSource} resizeMode="cover" style={styles.projectThumb} /> : (
        <View style={[styles.projectThumb, styles.projectPlaceholder, { backgroundColor: theme.colors.surfaceMuted }]}>
          <Text style={[styles.placeholderText, { color: theme.colors.textMuted }]}>{project.metadata?.width || '拼豆'}{project.metadata?.width ? ' × ' + project.metadata.height : ''}</Text>
        </View>
      )}
      <Text numberOfLines={1} style={[styles.projectTitle, { color: theme.colors.text }]}>{project.title}</Text>
      <Text style={[styles.projectDate, { color: theme.colors.textMuted }]}>{project.metadata?.width ? project.metadata.width + ' × ' + project.metadata.height : '拼豆图纸'}</Text>
    </Pressable>
  )
}

export default function BeethovenHomeScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const { setSession,ownerId,isCurrent,cacheScope } = useBeethovenSession()
  const [projects, setProjects] = useState<StudioProjectSummary[]>([])
  const [draft, setDraft] = useState<LocalBeethovenDraft | null>(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState<string | null>(null)

  useFocusEffect(useCallback(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setMessage(null)
      const local = await readLocalBeethovenDraft(ownerId)
      if (!cancelled&&isCurrent()) {setDraft(local);if(!local&&hasUnassignedLegacyBeethovenDraft())setMessage('旧版本草稿所属账号未能确认，已保留原文件。')}
      if (status === 'authenticated') {
        try {
          const result = await beethovenProjectApi.list()
          if (!cancelled&&isCurrent()) setProjects(result.projects.filter((item) => item.toolSlug === 'beads').slice(0, 4))
        } catch {
          if (!cancelled) setMessage('最近作品暂时无法读取，离线草稿仍保留在本机。')
        }
      } else if (!cancelled) {
        setProjects([])
      }
      if (!cancelled) setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [status,ownerId,isCurrent]))

  const chooseImage = async () => {
    if(!isCurrent())return
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!permission.granted) {
        Alert.alert('需要照片权限', '允许访问照片后，才能把图片转换成拼豆图纸。')
        return
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      })
      if (!isCurrent()||result.canceled) return
      const asset = result.assets[0]
      if (!asset) return
      router.push({
        pathname: '/beethoven/prepare',
        params: { uri: asset.uri, width: String(asset.width), height: String(asset.height), mimeType: asset.mimeType || '' },
      })
    } catch {
      Alert.alert('图片选择失败', '请重新打开相册选择图片。')
    }
  }

  const openLocal = () => {
    if (!draft||!isCurrent()) return
    const next: BeethovenSession = { id: draft.id, title: draft.title, description:draft.description, physicalCoverImage:draft.physicalCoverImage, data: draft.data, dirty: false, updatedAt: draft.updatedAt }
    setSession(next)
    router.push('/beethoven/editor')
  }

  const openProject = async (project: StudioProjectSummary) => {
    if(!isCurrent())return
    try {
      const response = await beethovenProjectApi.get(project.id)
      if(!isCurrent()||response.project.id!==project.id||response.project.toolSlug!=='beads')return
      const data = normalizeBeadProjectData(response.project.data)
      if (!data) throw new Error('项目格式无法识别')
      setSession({ id: response.project.id, title: response.project.title || '未命名作品', description:response.project.description, physicalCoverImage:response.project.physicalCoverImage, data, dirty: false, updatedAt: response.project.updatedAt })
      router.push('/beethoven/editor')
    } catch (error) {
      Alert.alert('项目暂时无法打开', getUserFacingErrorMessage(error, '请检查网络后重试。'))
    }
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={[styles.topBar, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" hitSlop={8} onPress={() => router.back()} style={styles.backButton}>
          <Text style={[styles.back, { color: theme.colors.text }]}>‹</Text>
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.colors.text }]}>贝多芬与我</Text>
        <View style={styles.backButton} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.shortcuts}>
          <StudioAction label="创作广场" primary onPress={()=>router.push("/beethoven/gallery" as never)}/>
          <StudioAction label="我的创作" onPress={()=>router.push("/beethoven/my" as never)}/>
          <StudioAction label="我的收益" onPress={()=>router.push("/creator-revenue")}/>
        </View>
        <View style={styles.creationHeader}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>开始创作</Text>
          <Text style={[styles.sectionNote, { color: theme.colors.textMuted }]}>选择作品类型</Text>
        </View>
        <View style={styles.creationGrid}>
          {[
            { title: '拼豆图纸', description: '转换与制作', type: 'beads', action: () => void chooseImage() },
            { title: '头像框', description: '设计与投稿', type: 'frame', action: () => { if (isCurrent()) router.push('/avatar-frame-editor') } },
            { title: '表情包', description: '制作与管理', type: 'sticker', action: () => { if (isCurrent()) router.push('/beethoven/stickers' as never) } },
          ].map(option => <Pressable key={option.type} accessibilityRole="button" accessibilityLabel={option.title} onPress={option.action} style={({pressed})=>[styles.creationTile,{backgroundColor:theme.colors.surface,borderColor:theme.colors.border,opacity:pressed?0.76:1}]}>
            <View style={[styles.creationIcon,{backgroundColor:theme.colors.accentSoft}]}>
              <Svg width={25} height={25} viewBox="0 0 24 24" fill="none" stroke={theme.colors.accent} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                {option.type==='beads'?<>{[4,10,16].flatMap(x=>[4,10,16].map(y=><Rect key={x+':'+y} x={x} y={y} width={4} height={4} rx={0.6}/>))}</>:option.type==='frame'?<><Circle cx={12} cy={12} r={9}/><Circle cx={12} cy={10} r={3}/><Path d="M6.5 19c.5-3 2.4-4.5 5.5-4.5s5 1.5 5.5 4.5"/></>:<><Path d="M5 3h14a2 2 0 0 1 2 2v10l-6 6H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><Path d="M15 21v-6h6M8 9h.01M16 9h.01M8 13q4 4 8 0"/></>}
              </Svg>
            </View>
            <Text style={[styles.creationName,{color:theme.colors.text}]} numberOfLines={1}>{option.title}</Text>
            <Text style={[styles.creationSub,{color:theme.colors.textMuted}]} numberOfLines={1}>{option.description}</Text>
          </Pressable>)}
        </View>

        {draft ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'继续编辑：' + draft.title} onPress={openLocal} style={[styles.resumeRow, { borderBottomColor: theme.colors.border }]}>
            <MiniPattern draft={draft} />
            <View style={styles.resumeCopy}>
              <Text style={[styles.resumeTitle, { color: theme.colors.text }]}>继续上次创作</Text>
              <Text numberOfLines={1} style={[styles.resumeSub, { color: theme.colors.textMuted }]}>{draft.title} · 本机草稿</Text>
            </View>
            <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
          </Pressable>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>最近拼豆图纸</Text>
          {projects.length > 0 ? <Pressable onPress={()=>router.push("/beethoven/my" as never)}><Text style={[styles.sectionNote,{color:theme.colors.accent}]}>查看全部 ›</Text></Pressable> : null}
        </View>
        {loading ? <ActivityIndicator color={theme.colors.accent} style={styles.loading} /> : projects.length ? (
          <View style={styles.projectGrid}>
            {projects.map((project) => <ProjectCard key={project.id} project={project} cacheScope={cacheScope} onPress={() => void openProject(project)} />)}
          </View>
        ) : !draft ? (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>还没有作品</Text>
            <Text style={[styles.emptySub, { color: theme.colors.textMuted }]}>选择一张图片，开始制作第一张图纸。</Text>
          </View>
        ) : null}
        {message ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>{message}</Text> : null}
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  topBar: { minHeight: 50, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 44, height: 44, justifyContent: 'center' },
  back: { fontSize: 32, lineHeight: 36 },
  topTitle: { fontSize: 16, fontWeight: '700' },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24 },
  shortcuts: { flexDirection: "row", gap: 7, flexWrap: "wrap", marginBottom: 18 },
  creationHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 9 },
  creationGrid: { flexDirection: "row", gap: 8 },
  creationTile: { flex: 1, minWidth: 0, minHeight: 102, borderWidth: 1, borderRadius: 9, padding: 9, justifyContent: "center", alignItems: "center", gap: 3 },
  creationIcon: { width: 38, height: 38, borderRadius: 9, alignItems: "center", justifyContent: "center", marginBottom: 3 },
  creationName: { fontSize: 13, fontWeight: "700" },
  creationSub: { fontSize: 10 },
  headline: { fontSize: 29, lineHeight: 38, fontWeight: '600', letterSpacing: -0.4 },
  intro: { fontSize: 14, lineHeight: 21, marginTop: 10, maxWidth: 310 },
  startButton: { marginTop: 24, height: 52, paddingHorizontal: 19, alignSelf: 'flex-start', flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  startMark: { fontSize: 22, color: '#fff', lineHeight: 24, marginTop: -2 },
  startLabel: { fontSize: 15, fontWeight: '700', color: '#fff' },
  resumeRow: { minHeight: 78, marginTop: 24, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 12 },
  miniPattern: { width: 54, height: 54, padding: 5, alignItems: 'center', justifyContent: 'center' },
  miniGrid: { width: 42, height: 42, flexDirection: 'row', flexWrap: 'wrap' },
  resumeCopy: { flex: 1, gap: 4 },
  resumeTitle: { fontSize: 14, fontWeight: '600' },
  resumeSub: { fontSize: 12 },
  chevron: { fontSize: 24, paddingHorizontal: 8 },
  sectionHeader: { marginTop: 28, marginBottom: 14, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  sectionNote: { fontSize: 12 },
  projectGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18 },
  projectCard: { width: '48%', paddingBottom: 4 },
  projectThumb: { width: '100%', aspectRatio: 1, backgroundColor: '#F2F4F7' },
  projectPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderText: { fontSize: 13 },
  projectTitle: { marginTop: 9, fontSize: 14, fontWeight: '600' },
  projectDate: { marginTop: 3, fontSize: 12 },
  loading: { marginVertical: 30 },
  emptyState: { paddingTop: 12, paddingBottom: 14 },
  emptyTitle: { fontSize: 15, fontWeight: '600' },
  emptySub: { marginTop: 5, fontSize: 13, lineHeight: 19 },
  message: { marginTop: 12, fontSize: 12, lineHeight: 18 },
})
