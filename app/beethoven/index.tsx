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
        <Pressable accessibilityRole="button" accessibilityLabel="创作头像框" onPress={() => { if (isCurrent()) router.push('/avatar-frame-editor') }} style={[styles.backButton, { alignItems: 'flex-end' }]}>
          <Text style={{ color: theme.colors.accent, fontSize: 12, fontWeight: '600' }}>头像框</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={{flexDirection:"row",gap:8,flexWrap:"wrap",marginBottom:22}}><StudioAction label="创作广场" primary onPress={()=>router.push("/beethoven/gallery" as never)}/><StudioAction label="我的创作" onPress={()=>router.push("/beethoven/my" as never)}/><StudioAction label="我的收益" onPress={()=>router.push("/creator-revenue")}/><StudioAction label="表情包制作" onPress={()=>router.push("/beethoven/stickers" as never)}/></View>
        <Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>拼豆图纸</Text>
        <Text style={[styles.headline, { color: theme.colors.text }]}>把喜欢的画面，{ '\n' }慢慢填满。</Text>
        <Text style={[styles.intro, { color: theme.colors.textMuted }]}>从一张图片开始，生成可继续编辑的拼豆图纸。</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="开始创作，选择一张图片" onPress={() => void chooseImage()} style={({ pressed }) => [styles.startButton, { backgroundColor: theme.colors.accent, opacity: pressed ? 0.82 : 1 }]}>
          <Text style={styles.startMark}>＋</Text>
          <Text style={styles.startLabel}>开始创作</Text>
        </Pressable>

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
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>最近作品</Text>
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
  content: { paddingHorizontal: 22, paddingTop: 28, paddingBottom: 36 },
  eyebrow: { fontSize: 12, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 10 },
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
