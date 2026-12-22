import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import * as ImagePicker from 'expo-image-picker'
import { File } from 'expo-file-system'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { profileApi } from '@/src/api/profile'
import { Screen } from '@/src/components/Screen'
import { openOriginalGif, ORIGINAL_GIF_PICKER, OriginalGifError } from '@/src/lib/gif-original'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'

type EditableProfile = {
  nickname: string
  bio: string
  avatarUrl: string | null
  backgroundUrl: string | null
}

const EMPTY_PROFILE: EditableProfile = { nickname: '', bio: '', avatarUrl: null, backgroundUrl: null }

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

export default function ProfileEditScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const [profile, setProfile] = useState(EMPTY_PROFILE)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'background' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const picking = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const raw = (await profileApi.me()).profile
      if (!raw) throw new Error('Profile response was empty')
      const nested = raw.profile && typeof raw.profile === 'object' ? raw.profile as Record<string, unknown> : {}
      setProfile({
        nickname: text(raw.nickname),
        bio: text(raw.bio || nested.bio),
        avatarUrl: text(raw.avatarUrl || nested.avatarUrl) || null,
        backgroundUrl: text(raw.backgroundUrl || nested.backgroundUrl) || null,
      })
    } catch {
      setError('资料暂时无法加载，请重试。')
    } finally {
      setLoading(false)
    }
  }, [])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  const chooseImage = useCallback(async (kind: 'avatar' | 'background', gif: boolean, generation: number) => {
    const isCurrent = () => generation === apiClient.getSessionGeneration()
    if (uploading || saving || picking.current || !isCurrent()) return
    picking.current = true
    try {
      // Keep the original crop/quality for ordinary pictures; a GIF must never enter that path.
      const selection = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        ...(gif ? ORIGINAL_GIF_PICKER : { allowsEditing: true, aspect: kind === 'avatar' ? [1, 1] : [16, 9], quality: 0.9 }),
      })
      if (selection.canceled || !selection.assets[0] || !isCurrent()) return
      setUploading(kind)
      setError(null)
      setSaved(false)
      const asset = selection.assets[0]
      const original = gif ? openOriginalGif(asset) : null
      const form = new FormData()
      form.append('kind', kind)
      form.append('file', original?.file ?? new File(asset.uri), original?.name ?? asset.fileName ?? `${kind}.jpg`)
      if (!isCurrent()) return
      const response = await profileApi.uploadProfileImage(form)
      if (!isCurrent()) return
      setProfile((current) => ({ ...current, [kind === 'avatar' ? 'avatarUrl' : 'backgroundUrl']: response.url }))
      setSaved(true)
    } catch (cause) {
      if (isCurrent()) setError(cause instanceof OriginalGifError ? cause.message : getUserFacingErrorMessage(cause, '图片上传失败，请重试。'))
    } finally {
      picking.current = false
      setUploading(null)
    }
  }, [saving, uploading])

  const showImageChoice = (kind: 'avatar' | 'background') => {
    if (uploading || saving || picking.current) return
    const generation = apiClient.getSessionGeneration()
    Alert.alert(kind === 'avatar' ? '更换头像' : '更换主页背景', '普通图片可裁剪；动态 GIF 请直接上传原动图，以保留完整动画。', [
      { text: '取消', style: 'cancel' },
      { text: '普通图片（裁剪）', onPress: () => void chooseImage(kind, false, generation) },
      { text: '动态 GIF（原动图）', onPress: () => void chooseImage(kind, true, generation) },
    ])
  }

  const save = useCallback(async () => {
    if (saving || !profile.nickname.trim()) return
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      await profileApi.updateProfile({ nickname: profile.nickname.trim(), bio: profile.bio.trim() })
      setSaved(true)
      router.back()
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '资料暂时无法保存，请重试。'))
    } finally {
      setSaving(false)
    }
  }, [profile.bio, profile.nickname, router, saving])

  const backgroundUri = resolveMediaUrl(profile.backgroundUrl)
  const avatarUri = resolveMediaUrl(profile.avatarUrl)

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
          <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="返回个人主页" onPress={() => router.back()} style={styles.headerButton}><Text style={{ color: theme.colors.text, fontSize: 26 }}>‹</Text></Pressable>
            <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: theme.colors.text, fontSize: 16, fontWeight: '700' }}>编辑资料</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="保存资料" disabled={saving || loading || !profile.nickname.trim()} onPress={() => void save()} style={styles.headerButton}>
              {saving ? <ActivityIndicator color={theme.colors.accent} size="small" /> : <Text style={{ color: theme.colors.accent, fontSize: 14, fontWeight: '700' }}>保存</Text>}
            </Pressable>
          </View>
          {loading ? <View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /></View> : (
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>个人资料</Text>
              <View style={[styles.imageRow, { borderBottomColor: theme.colors.border }]}>
                <View style={styles.avatarFrame}>
                  {avatarUri ? <Image source={{ uri: avatarUri }} style={styles.avatar} /> : <View style={[styles.avatar, { backgroundColor: theme.colors.surfaceMuted }]} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldTitle, { color: theme.colors.text }]}>头像</Text>
                  <Text style={[styles.description, { color: theme.colors.textMuted }]}>支持常见图片格式，上传后立即保存。</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="更换头像" disabled={uploading !== null} onPress={() => showImageChoice('avatar')} style={[styles.smallButton, { borderColor: theme.colors.border }]}>
                  {uploading === 'avatar' ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent, fontSize: 12, fontWeight: '600' }}>更换</Text>}
                </Pressable>
              </View>

              <View style={[styles.backgroundRow, { borderBottomColor: theme.colors.border }]}>
                <View style={[styles.backgroundPreview, { backgroundColor: theme.colors.surfaceMuted }]}>
                  {backgroundUri ? <Image source={{ uri: backgroundUri }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldTitle, { color: theme.colors.text }]}>主页背景</Text>
                  <Text style={[styles.description, { color: theme.colors.textMuted }]}>建议使用横向图片。</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="更换主页背景" disabled={uploading !== null} onPress={() => showImageChoice('background')} style={[styles.smallButton, { borderColor: theme.colors.border }]}>
                  {uploading === 'background' ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent, fontSize: 12, fontWeight: '600' }}>更换</Text>}
                </Pressable>
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldTitle, { color: theme.colors.text }]}>昵称</Text>
                <TextInput accessibilityLabel="昵称" maxLength={30} onChangeText={(nickname) => { setSaved(false); setProfile((current) => ({ ...current, nickname })) }} placeholder="输入昵称" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, borderBottomColor: theme.colors.border }]} value={profile.nickname} />
              </View>
              <View style={styles.field}>
                <Text style={[styles.fieldTitle, { color: theme.colors.text }]}>简介</Text>
                <TextInput accessibilityLabel="个人简介" maxLength={160} multiline onChangeText={(bio) => { setSaved(false); setProfile((current) => ({ ...current, bio })) }} placeholder="介绍一下自己" placeholderTextColor={theme.colors.textMuted} style={[styles.input, styles.bioInput, { color: theme.colors.text, borderBottomColor: theme.colors.border }]} value={profile.bio} />
              </View>
              {error ? <Text accessibilityRole="alert" style={[styles.feedback, { color: theme.colors.danger }]}>{error}</Text> : null}
              {saved && !error ? <Text accessibilityLiveRegion="polite" style={[styles.feedback, { color: theme.colors.textMuted }]}>已保存</Text> : null}
              <Pressable accessibilityRole="button" disabled={saving || uploading !== null || !profile.nickname.trim()} onPress={() => void save()} style={[styles.saveButton, { backgroundColor: theme.colors.accent, opacity: saving || uploading !== null || !profile.nickname.trim() ? 0.55 : 1 }]}>
                {saving ? <ActivityIndicator color={theme.colors.background} /> : <Text style={{ color: theme.colors.background, fontWeight: '700' }}>保存资料</Text>}
              </Pressable>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 54, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10 },
  headerButton: { width: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 18, paddingBottom: 36 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionLabel: { marginTop: 22, marginBottom: 8, fontSize: 12, fontWeight: '600' },
  imageRow: { minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  avatarFrame: { width: 56, height: 56 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  backgroundRow: { minHeight: 94, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  backgroundPreview: { width: 84, height: 56, overflow: 'hidden', borderRadius: 5 },
  field: { marginTop: 22 },
  fieldTitle: { fontSize: 14, fontWeight: '700' },
  description: { marginTop: 4, fontSize: 11, lineHeight: 16 },
  smallButton: { minWidth: 56, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 8 },
  input: { minHeight: 44, marginTop: 6, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, fontSize: 15 },
  bioInput: { minHeight: 84, textAlignVertical: 'top' },
  feedback: { marginTop: 14, fontSize: 12 },
  saveButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 24, borderRadius: 7 },
})
