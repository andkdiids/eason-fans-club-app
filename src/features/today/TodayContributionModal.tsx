import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { File } from 'expo-file-system'
import { apiClient, ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { todayApi, type TodayImageSelection } from '@/src/api/today'
import { Screen } from '@/src/components/Screen'
import { resolveImageFilename, resolveImageMimeType } from '@/src/lib/image-upload'
import { archiveDateSuggestion, TODAY_TYPE_LABELS, todayImageSelectionError, validateTodayContribution, type TodayContribution, type TodayEventType, type TodayMonthDay, type TodayReceipt } from '@/src/features/today/model'
import { useAppTheme } from '@/src/theme'

export function TodayContributionModal({ date, onClose, onSubmitted }: { date: TodayMonthDay; onClose: () => void; onSubmitted: (receipt: TodayReceipt) => void }) {
  const theme = useAppTheme()
  const [ownerGeneration] = useState(() => apiClient.getSessionGeneration())
  const [form, setForm] = useState<TodayContribution>(() => ({ date: archiveDateSuggestion(date), type: 'CUSTOM', title: '', content: '', reference: '' }))
  const [image, setImage] = useState<TodayImageSelection | null>(null)
  const [saving, setSaving] = useState(false)
  const [picking, setPicking] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'uploading' | 'posting'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [uncertain, setUncertain] = useState(false)
  const lock = useRef(false), pickerLock = useRef(false), mounted = useRef(false)
  const uploaded = useRef<{ selection: TodayImageSelection; url: string } | null>(null)
  const isCurrent = useCallback(() => mounted.current && apiClient.getSessionGeneration() === ownerGeneration, [ownerGeneration])
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; uploaded.current = null } }, [])
  const update = (patch: Partial<TodayContribution>) => { if (lock.current) return; setForm(previous => ({ ...previous, ...patch })); if (!uncertain) setError(null) }
  const selectImage = async () => {
    if (!isCurrent() || pickerLock.current || lock.current) return
    pickerLock.current = true; setPicking(true)
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!isCurrent()) return
      if (!permission.granted) { setError('需要照片权限，请在系统设置中允许选择图片'); return }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, allowsEditing: false, quality: 1 })
      if (!isCurrent() || result.canceled || !result.assets[0]) return
      const asset = result.assets[0]
      const mimeType = resolveImageMimeType(asset.mimeType, asset.fileName || asset.uri)
      // Use actual file bytes' size, not only a possibly absent picker hint.
      const size = new File(asset.uri).size
      const validation = todayImageSelectionError(mimeType, size)
      if (validation) { setError(validation); return }
      const name = resolveImageFilename(asset.fileName, asset.uri, mimeType)
      setImage({ uri: asset.uri, name, mimeType, size }); uploaded.current = null
      if (!uncertain) setError(null)
    } catch (reason) { if (isCurrent()) setError(getUserFacingErrorMessage(reason, '图片暂时无法选择')) }
    finally { pickerLock.current = false; if (isCurrent()) setPicking(false) }
  }
  const removeImage = () => { if (!lock.current && !pickerLock.current) { setImage(null); uploaded.current = null; if (!uncertain) setError(null) } }
  const close = () => { if (!lock.current && !pickerLock.current) onClose() }
  const submit = async () => {
    if (!isCurrent() || lock.current || pickerLock.current) return
    let draft: TodayContribution
    try { draft = validateTodayContribution(form) }
    catch { setError('请填写有效日期、分类，标题至少 2 字，内容至少 5 字。'); return }
    lock.current = true; setSaving(true); setError(null); setUncertain(false)
    let posting = false
    try {
      let imageUrl: string | undefined
      if (image) {
        const existing = uploaded.current
        if (existing?.selection === image) imageUrl = existing.url
        else {
          setPhase('uploading')
          imageUrl = await todayApi.uploadImage(image)
          if (!isCurrent()) return
          uploaded.current = { selection: image, url: imageUrl }
        }
      }
      if (!isCurrent()) return
      posting = true; setPhase('posting')
      const receipt = await todayApi.submit(draft, imageUrl)
      if (isCurrent()) onSubmitted(receipt)
    } catch (reason) {
      if (!isCurrent()) return
      // A response lost after the server commits is not proof of failure. No
      // automatic mutation retry; the user may explicitly choose after notice.
      const unknown = posting && (!(reason instanceof ApiError) || reason.status === 0 || reason.status >= 500 || reason.category === 'JSON_PARSE_ERROR')
      setUncertain(unknown)
      setError(unknown ? '提交结果暂无法确认，请先留意审核通知，避免重复投稿。' : getUserFacingErrorMessage(reason, '提交失败，请稍后重试'))
    } finally {
      lock.current = false
      if (isCurrent()) { setSaving(false); setPhase('idle') }
    }
  }
  const pressSubmit = () => {
    if (uncertain) Alert.alert('可能已经提交', '上次提交结果没有确认，再次提交可能重复。请先留意审核通知。', [{ text: '取消', style: 'cancel' }, { text: '仍要提交', onPress: () => void submit() }])
    else void submit()
  }
  const busy = saving || picking
  const inputStyle = [styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]
  return <Modal visible presentationStyle="fullScreen" animationType="slide" onRequestClose={close}>
    <Screen>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.topBar, { borderBottomColor: theme.colors.border }]}><Pressable accessibilityRole="button" disabled={busy} onPress={close} style={styles.topAction}><Text style={[styles.link, { color: busy ? theme.colors.textMuted : theme.colors.accent }]}>取消</Text></Pressable><Text style={[styles.title, { color: theme.colors.text }]}>提交今日内容</Text><Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }} onPress={pressSubmit} style={[styles.topAction, styles.topRight]}><Text style={[styles.link, { color: busy ? theme.colors.textMuted : theme.colors.accent }]}>提交</Text></Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Text style={[styles.notice, { color: theme.colors.textMuted, backgroundColor: theme.colors.surfaceMuted }]}>补上一段与 Eason 有关的往事。一般投稿审核通过后才会公开。</Text>
          <Text style={[styles.label, { color: theme.colors.text }]}>事件日期</Text><TextInput accessibilityLabel="事件日期" editable={!busy} value={form.date} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} keyboardType="numbers-and-punctuation" autoCapitalize="none" autoCorrect={false} onChangeText={value => update({ date: value })} style={inputStyle} />
          <Text style={[styles.label, { color: theme.colors.text }]}>事件分类</Text>
          <View style={styles.types}>{(Object.keys(TODAY_TYPE_LABELS) as TodayEventType[]).map(type => <Pressable key={type} accessibilityRole="button" accessibilityState={{ selected: form.type === type, disabled: busy }} disabled={busy} onPress={() => update({ type })} style={[styles.typeChip, { borderColor: form.type === type ? theme.colors.accent : theme.colors.border, backgroundColor: form.type === type ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={[styles.typeLabel, { color: form.type === type ? theme.colors.accent : theme.colors.text }]}>{TODAY_TYPE_LABELS[type]}</Text></Pressable>)}</View>
          <View style={styles.fieldHeading}><Text style={[styles.label, { color: theme.colors.text }]}>标题</Text><Text style={[styles.counter, { color: theme.colors.textMuted }]}>{form.title.length}/160</Text></View><TextInput accessibilityLabel="标题" editable={!busy} value={form.title} maxLength={160} placeholder="例如：某张唱片正式发行" placeholderTextColor={theme.colors.textMuted} onChangeText={value => update({ title: value })} style={inputStyle} />
          <View style={styles.fieldHeading}><Text style={[styles.label, { color: theme.colors.text }]}>内容</Text><Text style={[styles.counter, { color: theme.colors.textMuted }]}>{form.content.length}/10000</Text></View><TextInput accessibilityLabel="内容" editable={!busy} value={form.content} maxLength={10000} multiline placeholder="写下事件经过和相关背景" placeholderTextColor={theme.colors.textMuted} onChangeText={value => update({ content: value })} style={[inputStyle, styles.bodyInput]} />
          <Text style={[styles.label, { color: theme.colors.text }]}>参考来源（选填）</Text><TextInput accessibilityLabel="参考来源" editable={!busy} value={form.reference} maxLength={500} placeholder="来源名称或参考资料" placeholderTextColor={theme.colors.textMuted} onChangeText={value => update({ reference: value })} style={inputStyle} />
          <Text style={[styles.label, { color: theme.colors.text }]}>图片（选填）</Text>
          <View style={[styles.imagePanel, { borderColor: theme.colors.border }]}>
            {image ? <Image source={{ uri: image.uri }} resizeMode="contain" style={[styles.preview, { backgroundColor: theme.colors.surfaceMuted }]} /> : null}
            <View style={styles.imageCopy}><Pressable accessibilityRole="button" disabled={busy} onPress={() => void selectImage()} style={styles.imageAction}><Text style={[styles.link, { color: theme.colors.accent }]}>{picking ? '正在选择…' : image ? '重新选择图片' : '＋ 选择图片'}</Text></Pressable><Text style={[styles.counter, { color: theme.colors.textMuted }]}>{image ? `${image.name} · ${(image.size / 1024 / 1024).toFixed(2)} MB` : 'JPEG / PNG / WebP / GIF · 最大 10 MB'}</Text></View>
            {image ? <Pressable accessibilityRole="button" disabled={busy} onPress={removeImage} style={styles.imageAction}><Text style={[styles.link, { color: theme.colors.danger }]}>删除</Text></Pressable> : null}
          </View>
          {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={pressSubmit} style={[styles.primary, { backgroundColor: theme.colors.accent, opacity: busy ? .55 : 1 }]}>{saving ? <ActivityIndicator size="small" color={theme.colors.background} /> : null}<Text style={[styles.primaryLabel, { color: theme.colors.background }]}>{phase === 'uploading' ? '正在上传图片…' : phase === 'posting' ? '正在提交…' : uncertain ? '再次提交（请确认）' : '提交记录'}</Text></Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  </Modal>
}
const styles = StyleSheet.create({ flex: { flex: 1 }, topBar: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth }, topAction: { minWidth: 65, minHeight: 44, justifyContent: 'center' }, topRight: { alignItems: 'flex-end' }, link: { fontSize: 13, fontWeight: '700' }, title: { fontSize: 18, fontWeight: '800' }, content: { padding: 14, paddingBottom: 28, gap: 6 }, notice: { fontSize: 12, lineHeight: 18, borderRadius: 6, padding: 9 }, label: { fontSize: 14, fontWeight: '700', marginTop: 6 }, input: { minHeight: 44, paddingHorizontal: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, fontSize: 14 }, types: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 }, typeChip: { minHeight: 36, borderRadius: 5, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 9, justifyContent: 'center' }, typeLabel: { fontSize: 12, fontWeight: '600' }, fieldHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, counter: { fontSize: 11, lineHeight: 16 }, bodyInput: { minHeight: 100, textAlignVertical: 'top', paddingVertical: 8 }, imagePanel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }, preview: { width: 64, height: 64, borderRadius: 4 }, imageCopy: { flex: 1 }, imageAction: { minHeight: 40, justifyContent: 'center' }, error: { fontSize: 13, lineHeight: 18 }, primary: { minHeight: 44, borderRadius: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 7 }, primaryLabel: { fontSize: 14, fontWeight: '800' } })
