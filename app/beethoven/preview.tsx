import { getUserFacingErrorMessage } from '@/src/api/client'
import { Canvas, Picture } from '@shopify/react-native-skia'
import { useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { useBeethovenSession } from '@/src/features/beethoven/session'
import { savePngToPhotoLibrary } from '@/src/features/beethoven/core/device-export'
import { exportPatternToPng, buildPatternPicture, buildViewportPicture } from '@/src/features/beethoven/core/renderer'
import { saveBeethovenProject } from '@/src/features/beethoven/core/save-project'
import { writeLocalBeethovenDraft } from '@/src/features/beethoven/core/local-draft'
import { useAuth } from '@/src/auth/AuthProvider'
import { studioCommunityApi } from '@/src/features/beethoven/core/community-api'
import { useAppTheme } from '@/src/theme'

function ArtworkCanvas({ pattern }: { pattern: NonNullable<ReturnType<typeof useBeethovenSession>['session']>['data']['pattern'] }) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const picture = useMemo(() => buildPatternPicture(pattern, null, true), [pattern])
  const viewport = useMemo(
    () => size.width > 0 && size.height > 0 ? buildViewportPicture(picture, size.width, size.height, 1, 0, 0, pattern.width, pattern.height) : null,
    [picture, pattern.height, pattern.width, size.height, size.width],
  )
  useEffect(() => () => picture.dispose(), [picture])
  useEffect(() => () => viewport?.picture.dispose(), [viewport?.picture])
  return (
    <View onLayout={(event) => setSize({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })} style={styles.artwork}>
      {viewport ? <Canvas style={StyleSheet.absoluteFill}><Picture picture={viewport.picture} /></Canvas> : null}
    </View>
  )
}

export default function BeethovenPreviewScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { session, setSession,ownerId,isCurrent } = useBeethovenSession()
  const { status } = useAuth()
  const [exporting, setExporting] = useState(false)
  const [saving, setSaving] = useState(false)
  const savingRef=useRef(false)
  const [resolution, setResolution] = useState<string | null>(null)

  if (!session) {
    return <Screen><View style={styles.center}><Text style={{ color: theme.colors.text }}>没有可预览的作品。</Text><Action label="返回工作室" onPress={() => router.replace('/beethoven')} /></View></Screen>
  }

  const saveProject = async (publish=false) => {
    if(savingRef.current||!isCurrent())return
    if (status !== 'authenticated') {
      Alert.alert('需要登录', '本机草稿会自动保存；登录后可以保存到 Web Studio 项目。')
      return
    }
    savingRef.current=true
    setSaving(true)
    try {
      const result = await saveBeethovenProject({
        projectId: session.id, ownerId, current:isCurrent,
        title: session.title,
        data: session.data,
      })
      if(!isCurrent())return
      const next = { ...session, id: result.project.id, data: result.data, dirty: false, updatedAt: result.project.updatedAt }
      setSession(next)
      writeLocalBeethovenDraft(ownerId,{ id: next.id, title: next.title, data: next.data, updatedAt: next.updatedAt })
      if(publish){const submitted=await studioCommunityApi.publish(result.project.id);if(!isCurrent())return;if(submitted.ok!==true||submitted.visibility!=='PUBLIC'||!['APPROVED','PENDING'].includes(submitted.reviewStatus))throw Error('审核状态尚未确认');Alert.alert('已提交公开审核',submitted.message||'等待审核');router.replace('/beethoven/my' as never)}else Alert.alert('已保存', '作品项目已保存，可以稍后继续编辑。')
    } catch (error) {
      if(isCurrent())Alert.alert(publish?'提交结果未确认':'保存失败', getUserFacingErrorMessage(error, publish?'作品保存或投稿结果未确认，请在我的创作核对。':'作品仍保存在本机草稿中。'))
    } finally {
      savingRef.current=false
      if(isCurrent())setSaving(false)
    }
  }

  const saveDevice = async () => {
    setExporting(true)
    try {
      const output = await exportPatternToPng(session.data.pattern)
      if(!isCurrent())return
      setResolution(output.width + ' × ' + output.height)
      await savePngToPhotoLibrary(output.uri)
      Alert.alert('已保存到照片', '拼豆作品已按图纸尺寸导出，参考图未包含在图片中。')
    } catch (error) {
      Alert.alert('保存失败', getUserFacingErrorMessage(error, '请检查照片权限后重试。'))
    } finally {
      setExporting(false)
    }
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={[styles.topBar, { borderBottomColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回编辑" onPress={() => router.back()} style={styles.topButton}><Text style={[styles.back, { color: theme.colors.text }]}>‹</Text></Pressable>
        <Text style={[styles.title, { color: theme.colors.text }]}>完成</Text>
        <View style={styles.topButton} />
      </View>
      <View style={styles.body}>
        <View style={styles.canvasFrame}>
          <ArtworkCanvas pattern={session.data.pattern} />
        </View>
        <Text style={[styles.caption, { color: theme.colors.textMuted }]}>
          {session.data.pattern.width} × {session.data.pattern.height} 格 · 参考图不会出现在作品导出中
        </Text>
        {resolution ? <Text style={[styles.resolution, { color: theme.colors.textMuted }]}>上次导出 {resolution} px</Text> : null}
      </View>
      <View style={[styles.actions, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border }]}>
        {exporting || saving ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : null}
        <Action label="保存作品" secondary disabled={saving || exporting} onPress={() => void saveProject()} />
        <Action label="提交创作广场审核" secondary disabled={saving || exporting} onPress={()=>Alert.alert("公开作品","审核通过后会在创作广场公开。",[{text:"取消",style:"cancel"},{text:"确认提交",onPress:()=>void saveProject(true)}])}/>
        <Action label="保存到设备" disabled={exporting || saving} onPress={() => void saveDevice()} />
      </View>
    </Screen>
  )
}

function Action({ label, onPress, secondary = false, disabled = false }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.action, { backgroundColor: secondary ? theme.colors.surface : theme.colors.accent, borderColor: secondary ? theme.colors.border : theme.colors.accent, opacity: disabled ? 0.45 : pressed ? 0.78 : 1 }]}><Text style={{ color: secondary ? theme.colors.text : '#fff', fontWeight: '600' }}>{label}</Text></Pressable>
}

const styles = StyleSheet.create({
  topBar: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  topButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { fontSize: 32, lineHeight: 38 },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 20 },
  canvasFrame: { flex: 1, minHeight: 180, borderWidth: StyleSheet.hairlineWidth, borderColor: '#D6DCE3', backgroundColor: '#FFFFFF' },
  artwork: { flex: 1, backgroundColor: '#FFFFFF' },
  caption: { marginTop: 12, textAlign: 'center', fontSize: 13 },
  resolution: { marginTop: 4, textAlign: 'center', fontSize: 11 },
  actions: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, gap: 9 },
  spinner: { marginBottom: 1 },
  action: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
})
