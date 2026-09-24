import { useMemo, useRef, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, PixelRatio, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native'
import { captureRef } from 'react-native-view-shot'
import type { View as NativeView } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { TextCardCanvas } from '@/src/components/TextCardCanvas'
import { fitTextCardFont } from '@/src/lib/text-card-font-fit'
import { DEFAULT_TEXT_CARD_TEMPLATE_ID, getTextCardTemplate, TEXT_CARD_EXPORT_HEIGHT, TEXT_CARD_EXPORT_WIDTH, TEXT_CARD_FILE_NAME, TEXT_CARD_TEMPLATES } from '@/src/lib/text-card-templates'
import { useAppTheme } from '@/src/theme'

export function TextCardEditor({ text, templateId, onTextChange, onTemplateChange, onBack, onGenerated, onRetryUpload }: {
  text: string
  templateId: string
  onTextChange: (value: string) => void
  onTemplateChange: (value: string) => void
  onBack: () => void
  onGenerated: (uri: string, filename: string) => Promise<void>
  onRetryUpload: () => Promise<boolean>
}) {
  const theme = useAppTheme()
  const { width: windowWidth } = useWindowDimensions()
  const exportRef = useRef<NativeView>(null)
  const [exportReady, setExportReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uploadFailed, setUploadFailed] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const template = getTextCardTemplate(templateId || DEFAULT_TEXT_CARD_TEMPLATE_ID)
  const previewWidth = Math.min(windowWidth - 32, 510)
  const previewHeight = previewWidth * TEXT_CARD_EXPORT_HEIGHT / TEXT_CARD_EXPORT_WIDTH
  const fit = useMemo(() => fitTextCardFont(text.trim()), [text])
  const tileFit = useMemo(() => fitTextCardFont(text.trim() || '文字', { maxFontSizePx: 42, minFontSizePx: 18 }), [text])
  const exportLogicalWidth = TEXT_CARD_EXPORT_WIDTH / PixelRatio.get()
  const exportLogicalHeight = TEXT_CARD_EXPORT_HEIGHT / PixelRatio.get()

  const handleNext = async () => {
    if (busy || retrying || !exportReady) return
    if (!text.trim()) {
      setError('先写下要放进文字卡片的内容')
      return
    }
    if (!fit) {
      setError('文字太长，请删减后再生成')
      return
    }
    if (!exportRef.current) {
      setError('文字卡片生成失败，请重试')
      return
    }
    setBusy(true)
    setUploadFailed(false)
    setError(null)
    try {
      const uri = await captureRef(exportRef.current, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
        width: TEXT_CARD_EXPORT_WIDTH,
        height: TEXT_CARD_EXPORT_HEIGHT,
      })
      try {
        await onGenerated(uri, TEXT_CARD_FILE_NAME)
        onBack()
      } catch {
        setUploadFailed(true)
        setError('文字卡片已生成，但上传失败；可重试，文字和模板会保留。')
      }
    } catch {
      setError('文字卡片生成失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  const handleRetryUpload = async () => {
    if (retrying) return
    setRetrying(true)
    setError(null)
    try {
      const succeeded = await onRetryUpload()
      if (succeeded) onBack()
      else setError('上传仍未成功，请稍后重试。文字和模板已保留。')
    } catch {
      setError('上传仍未成功，请稍后重试。文字和模板已保留。')
    } finally {
      setRetrying(false)
    }
  }

  return <Screen edges={['top', 'bottom']}>
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.headerAction}><Text style={{ color: theme.colors.accent, fontSize: 15 }}>‹ 返回</Text></Pressable>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>文字卡片</Text>
        <View style={styles.headerAction} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.previewWrap}>
          <TextCardCanvas text={text.trim()} template={template} width={previewWidth} height={previewHeight} fontSizePx={fit?.fontSizePx ?? 72} />
        </View>
        <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>卡片文字</Text>
        <TextInput
          accessibilityLabel="文字卡片内容"
          maxLength={500}
          multiline
          onChangeText={(value) => { onTextChange(value); setError(null) }}
          placeholder="写下想分享的文字，支持换行和 Emoji"
          placeholderTextColor={theme.colors.textMuted}
          scrollEnabled
          style={[styles.textInput, { color: theme.colors.text, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
          textAlignVertical="top"
          value={text}
        />
        {text.trim() ? <Text style={[styles.fitHint, { color: fit ? theme.colors.textMuted : theme.colors.danger }]}>{fit ? `预览字号已适配 · ${fit.lineCount} 行` : '当前文字超出安全排版区域，请删减'}</Text> : null}
        <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>选择背景</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templates}>
          {TEXT_CARD_TEMPLATES.map((item) => {
            const selected = item.id === template.id
            return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { onTemplateChange(item.id); setError(null) }} style={styles.templateItem}>
              <View style={[styles.templatePreviewFrame, selected && { borderColor: theme.colors.accent, borderWidth: 2 }]}>
                <TextCardCanvas text={text.trim() || '文字'} template={item} width={52} height={TEXT_CARD_EXPORT_HEIGHT / TEXT_CARD_EXPORT_WIDTH * 52} fontSizePx={tileFit?.fontSizePx ?? 24} fontScale={0.22} />
              </View>
              <Text numberOfLines={1} style={[styles.templateName, { color: selected ? theme.colors.text : theme.colors.textMuted, fontWeight: selected ? '600' : '400' }]}>{item.name}</Text>
            </Pressable>
          })}
        </ScrollView>
        {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
        {uploadFailed ? <Pressable disabled={retrying} onPress={() => void handleRetryUpload()} style={[styles.retryButton, { borderColor: theme.colors.border }]}>{retrying ? <ActivityIndicator color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent }}>重试上传</Text>}</Pressable> : null}
        <Text style={[styles.exportNote, { color: theme.colors.textMuted }]}>高清 PNG · 1080 × 1317</Text>
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: theme.colors.background, borderTopColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" disabled={busy || retrying || !exportReady || !fit || !text.trim()} onPress={() => void handleNext()} style={[styles.nextButton, { backgroundColor: theme.colors.accent, opacity: busy || retrying || !exportReady || !fit || !text.trim() ? 0.55 : 1 }]}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.nextText}>下一步</Text>}
        </Pressable>
      </View>
      <View
        ref={exportRef}
        collapsable={false}
        onLayout={() => setExportReady(true)}
        pointerEvents="none"
        style={[styles.exportCanvas, { left: -exportLogicalWidth - 24, width: exportLogicalWidth, height: exportLogicalHeight }]}
      >
        <TextCardCanvas text={text.trim()} template={template} width={exportLogicalWidth} height={exportLogicalHeight} fontSizePx={fit?.fontSizePx ?? 72} />
      </View>
    </KeyboardAvoidingView>
  </Screen>
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  headerAction: { width: 56, minHeight: 40, justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '600' },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 18 },
  previewWrap: { alignItems: 'center', justifyContent: 'center' },
  sectionLabel: { marginTop: 16, marginBottom: 7, fontSize: 12, fontWeight: '600' },
  textInput: { minHeight: 72, maxHeight: 122, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, lineHeight: 22 },
  fitHint: { marginTop: 5, fontSize: 11 },
  templates: { alignItems: 'flex-start', gap: 10, paddingRight: 16 },
  templateItem: { width: 62, alignItems: 'center', gap: 5 },
  templatePreviewFrame: { borderWidth: 1, borderColor: 'transparent', borderRadius: 8, overflow: 'hidden' },
  templateName: { fontSize: 11 },
  error: { marginTop: 12, fontSize: 13, lineHeight: 18 },
  retryButton: { alignSelf: 'flex-start', minHeight: 36, marginTop: 8, paddingHorizontal: 13, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  exportNote: { marginTop: 11, fontSize: 11, textAlign: 'center' },
  footer: { paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  nextButton: { minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  nextText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  exportCanvas: { position: 'absolute', top: 0, opacity: 1 },
})
