import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { profileApi } from '@/src/api/profile'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

type Visibility = 'PRIVATE' | 'PUBLIC'

export default function ProfilePrivacyScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const [visibility, setVisibility] = useState<Visibility | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const response = await profileApi.privacy()
      if (typeof response.privacy?.showFavorites !== 'boolean') throw new Error('Invalid privacy response')
      setVisibility(response.privacy.showFavorites ? 'PUBLIC' : 'PRIVATE')
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const save = useCallback(async (next: Visibility) => {
    if (saving || visibility === null || next === visibility) return
    setSaving(true)
    setError(false)
    try {
      const response = await profileApi.updatePrivacy({ showFavorites: next === 'PUBLIC' })
      if (typeof response.privacy?.showFavorites !== 'boolean') throw new Error('Invalid privacy response')
      setVisibility(response.privacy.showFavorites ? 'PUBLIC' : 'PRIVATE')
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }, [saving, visibility])

  return (
    <Screen>
      <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="返回设置" hitSlop={8} onPress={() => router.back()} style={styles.headerButton}><Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text></Pressable>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>隐私设置</Text>
          <View style={styles.headerButton} />
        </View>
        <View style={styles.content}>
          <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>个人资料</Text>
          <View style={[styles.settingBlock, { borderBottomColor: theme.colors.border }]}>
            <Text style={[styles.settingTitle, { color: theme.colors.text }]}>收藏可见范围</Text>
            <Text style={[styles.settingDescription, { color: theme.colors.textMuted }]}>控制其他人是否可以浏览你公开的已收藏帖子。每个收藏合集仍可单独设为公开或私密。</Text>
            {loading ? <ActivityIndicator color={theme.colors.accent} size="small" style={styles.loader} /> : error && visibility === null ? (
              <View style={styles.errorRow}>
                <Text style={[styles.errorText, { color: theme.colors.textMuted }]}>隐私设置暂时无法加载。</Text>
                <Pressable accessibilityRole="button" onPress={() => void load()}><Text style={{ color: theme.colors.accent, fontWeight: '600' }}>重试</Text></Pressable>
              </View>
            ) : (
              <View accessibilityRole="radiogroup" accessibilityLabel="收藏可见范围" style={styles.options}>
                {([{ value: 'PRIVATE', label: '仅自己可见' }, { value: 'PUBLIC', label: '所有人可见' }] as const).map((option) => {
                  const selected = visibility === option.value
                  return <Pressable key={option.value} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{ selected, disabled: saving }} disabled={saving} onPress={() => void save(option.value)} style={[styles.option, { borderColor: selected ? theme.colors.accent : theme.colors.border }]} testID={`profile-privacy-${option.value.toLowerCase()}`}>
                    <View style={[styles.radio, { borderColor: selected ? theme.colors.accent : theme.colors.textMuted }]}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: selected ? theme.colors.accent : 'transparent' }} /></View>
                    <Text style={{ color: selected ? theme.colors.accent : theme.colors.text, fontSize: 13, fontWeight: selected ? '600' : '500' }}>{option.label}</Text>
                    {saving && selected ? <ActivityIndicator size="small" color={theme.colors.accent} style={styles.savingIndicator} /> : null}
                  </Pressable>
                })}
              </View>
            )}
            {error && visibility !== null ? <Text accessibilityRole="alert" style={[styles.errorText, { color: theme.colors.textMuted }]}>未能保存更改，请重试。</Text> : null}
          </View>
        </View>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  content: { paddingHorizontal: 18, paddingTop: 22 },
  sectionLabel: { marginBottom: 8, fontSize: 12, fontWeight: '600' },
  settingBlock: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  settingTitle: { fontSize: 15, fontWeight: '700' },
  settingDescription: { marginTop: 6, fontSize: 12, lineHeight: 18 },
  options: { flexDirection: 'row', gap: 10, marginTop: 16 },
  option: { minHeight: 44, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 8 },
  radio: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderRadius: 8 },
  loader: { alignSelf: 'flex-start', marginTop: 16 },
  errorRow: { flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 16 },
  errorText: { marginTop: 12, fontSize: 12 },
  savingIndicator: { marginLeft: 3 },
})
