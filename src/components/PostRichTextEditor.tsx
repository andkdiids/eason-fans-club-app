import { useEffect, useMemo, useState } from 'react'
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useAppTheme } from '@/src/theme'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { appendRichTextBlock, appendRichTextImage, isRichTextContent, removeRichTextBlock, removeRichTextImage, setRichTextBlockType, toggleRichTextMark, updateRichTextNode, wrapRichTextBlock } from '@/src/lib/rich-content-editor'
import type { RichTextContent, RichTextNode } from '@/src/types/post'

type Props = {
  value: RichTextContent
  onChange: (value: RichTextContent) => void
  onPickImage?: () => Promise<string | null>
  disabled?: boolean
  testID?: string
}

function markStyle(node: RichTextNode) {
  const marks = node.marks || []
  const colorTokens: Record<string, string> = { gray: '#64748b', red: '#dc2626', orange: '#ea580c', yellow: '#ca8a04', green: '#16a34a', cyan: '#0891b2', blue: '#2563eb', purple: '#9333ea', pink: '#db2777' }
  const fontSizes: Record<string, number> = { small: 13, normal: 15, large: 18, title: 22 }
  const colorMark = marks.find((mark) => mark.type === 'textColor')
  const sizeMark = marks.find((mark) => mark.type === 'fontSize')
  return {
    fontWeight: marks.some((mark) => mark.type === 'bold') ? '700' as const : '400' as const,
    fontStyle: marks.some((mark) => mark.type === 'italic') ? 'italic' as const : 'normal' as const,
    textDecorationLine: marks.some((mark) => mark.type === 'strike') ? 'line-through' as const : marks.some((mark) => mark.type === 'link') ? 'underline' as const : 'none' as const,
    color: typeof colorMark?.attrs?.token === 'string' ? colorTokens[colorMark.attrs.token] : undefined,
    fontSize: typeof sizeMark?.attrs?.token === 'string' ? fontSizes[sizeMark.attrs.token] : undefined,
    fontFamily: marks.some((mark) => mark.type === 'code') ? 'monospace' as const : undefined,
  }
}

function nodeTitle(node: RichTextNode) {
  const attrs = node.attrs || {}
  if (node.type === 'userMention') return `提及：${String(attrs.displayName || '用户')}`
  if (node.type === 'postReference') return `帖子引用：${String(attrs.title || '帖子')}`
  if (node.type === 'musicReference') return `歌曲引用：${String(attrs.title || '歌曲')}`
  if (node.type === 'activityReference') return `活动引用：${String(attrs.title || attrs.titleSnapshot || '活动')}`
  if (node.type === 'materialReference') return `物料引用：${String(attrs.title || attrs.titleSnapshot || '物料')}`
  return `暂不支持编辑的内容（${node.type}），保存时将原样保留`
}

export function PostRichTextEditor({ value, onChange, onPickImage, disabled = false, testID = 'post-rich-text-editor' }: Props) {
  const theme = useAppTheme()
  const [activeBlock, setActiveBlock] = useState(0)
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [imageBusy, setImageBusy] = useState(false)
  const current = useMemo(() => isRichTextContent(value) ? value : { type: 'doc' as const, content: [] }, [value])

  useEffect(() => {
    if (activeBlock >= current.content.length) setActiveBlock(Math.max(0, current.content.length - 1))
  }, [activeBlock, current.content.length])

  const commit = (next: RichTextContent) => onChange(next)
  const applyMark = (type: 'bold' | 'italic' | 'strike') => commit(toggleRichTextMark(current, activeBlock, type))

  const addImage = async () => {
    if (!onPickImage || imageBusy) return
    setImageBusy(true)
    try {
      const url = await onPickImage()
      if (url) commit(appendRichTextImage(current, url))
    } finally {
      setImageBusy(false)
    }
  }

  const updateText = (path: number[], text: string) => {
    commit(updateRichTextNode(current, path, (node) => ({ ...node, text })))
  }

  const renderNode = (node: RichTextNode, path: number[], blockIndex: number): React.ReactNode => {
    if (node.type === 'text') {
      return <TextInput key={path.join('-')} accessibilityLabel="富文本片段" editable={!disabled} multiline value={node.text || ''} onFocus={() => setActiveBlock(blockIndex)} onChangeText={(text) => updateText(path, text)} placeholder="写下正文" placeholderTextColor={theme.colors.textMuted} style={[styles.inlineInput, current.content.length === 1 && path.length === 2 && current.content[0]?.type === 'paragraph' && styles.singleParagraph, markStyle(node), { color: markStyle(node).color || theme.colors.text }]} />
    }
    if (node.type === 'image') {
      const src = typeof node.attrs?.src === 'string' ? node.attrs.src : ''
      const uri = resolveMediaUrl(src)
      return <View key={path.join('-')} style={styles.inlineImageRow}>{uri ? <Image source={{ uri }} resizeMode="contain" style={styles.inlineImage} /> : <Text style={{ color: theme.colors.danger }}>图片地址无效</Text>}<Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>正文图片</Text><Pressable accessibilityRole="button" disabled={disabled} onPress={() => commit(removeRichTextImage(current, src))}><Text style={{ color: theme.colors.danger, fontSize: 12 }}>移除图片</Text></Pressable></View>
    }
    if (node.type === 'hardBreak') return <Text key={path.join('-')} style={{ color: theme.colors.textMuted }}>↵ 换行</Text>
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'codeBlock' || node.type === 'listItem') {
      const children = node.content || []
      const headingLevel = Number(node.attrs?.level || 2)
      return <View key={path.join('-')} style={[styles.block, node.type === 'heading' && { borderLeftWidth: 2, borderLeftColor: theme.colors.accent, paddingLeft: 8 }]}>{children.length ? children.map((child, index) => renderNode(child, [...path, index], blockIndex)) : <TextInput accessibilityLabel="空白正文段落" editable={!disabled} value="" onFocus={() => setActiveBlock(blockIndex)} onChangeText={(text) => { const next = updateRichTextNode(current, path, (block) => ({ ...block, content: [{ type: 'text', text }] })); commit(next) }} placeholder="写下正文" placeholderTextColor={theme.colors.textMuted} multiline style={[styles.inlineInput, current.content.length === 1 && path.length === 1 && node.type === 'paragraph' && styles.singleParagraph, { fontSize: node.type === 'heading' ? (headingLevel === 1 ? 23 : 18) : 15, fontWeight: node.type === 'heading' ? '700' : '400', color: theme.colors.text }]} />}{path.length === 1 && (current.content.length > 1 || node.type !== 'paragraph') ? <Pressable accessibilityRole="button" accessibilityLabel="删除正文段落" disabled={disabled} onPress={() => commit(removeRichTextBlock(current, path[0]))} style={styles.removeBlock}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>移除段落</Text></Pressable> : null}</View>
    }
    if (node.type === 'blockquote') return <View key={path.join('-')} style={[styles.quote, { borderColor: theme.colors.accent }]}>{(node.content || []).map((child, index) => renderNode(child, [...path, index], blockIndex))}</View>
    if (node.type === 'bulletList' || node.type === 'orderedList') return <View key={path.join('-')} style={styles.list}>{(node.content || []).map((child, index) => <View key={`${path.join('-')}-${index}`} style={styles.listRow}><Text style={{ color: theme.colors.accent }}>{node.type === 'orderedList' ? `${index + 1}.` : '•'}</Text><View style={styles.listItem}>{renderNode(child, [...path, index], blockIndex)}</View></View>)}</View>
    if (node.type === 'horizontalRule') return <View key={path.join('-')} style={[styles.rule, { backgroundColor: theme.colors.border }]} />
    return <View key={path.join('-')} style={[styles.preservedNode, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted }]}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{nodeTitle(node)}</Text></View>
  }

  return (
    <View testID={testID}>
      <View style={styles.document}>
        {current.content.map((node, index) => <View key={`block-${index}`} onTouchStart={() => setActiveBlock(index)}>{renderNode(node, [index], index)}</View>)}
        {!current.content.length ? <Text style={{ color: theme.colors.textMuted }}>正文为空，请添加段落。</Text> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.toolbar} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border }} keyboardShouldPersistTaps="handled">
        <ToolbarButton disabled={disabled} label="正文" onPress={() => commit(setRichTextBlockType(current, activeBlock, 'paragraph'))} />
        <ToolbarButton disabled={disabled} label="标题" onPress={() => commit(setRichTextBlockType(current, activeBlock, current.content[activeBlock]?.type === 'heading' ? 'paragraph' : 'heading', 2))} />
        <ToolbarButton disabled={disabled} label="B" strong onPress={() => applyMark('bold')} />
        <ToolbarButton disabled={disabled} label="I" italic onPress={() => applyMark('italic')} />
        <ToolbarButton disabled={disabled} label="删除线" onPress={() => applyMark('strike')} />
        <ToolbarButton disabled={disabled} label="引用" onPress={() => commit(wrapRichTextBlock(current, activeBlock, 'blockquote'))} />
        <ToolbarButton disabled={disabled} label="• 列表" onPress={() => commit(wrapRichTextBlock(current, activeBlock, 'bulletList'))} />
        <ToolbarButton disabled={disabled} label="1. 列表" onPress={() => commit(wrapRichTextBlock(current, activeBlock, 'orderedList'))} />
        <ToolbarButton disabled={disabled} label="链接" onPress={() => { setLinkUrl(''); setLinkOpen(true) }} />
        <ToolbarButton label={imageBusy ? '上传中…' : '图片'} disabled={disabled || !onPickImage || imageBusy} onPress={() => void addImage()} />
        <ToolbarButton disabled={disabled} label="＋段落" onPress={() => { const next = appendRichTextBlock(current); commit(next); setActiveBlock(next.content.length - 1) }} />
        <ToolbarButton disabled={disabled} label="分隔线" onPress={() => commit(appendRichTextBlock(current, 'horizontalRule'))} />
      </ScrollView>
      <Modal visible={linkOpen} transparent animationType="fade" onRequestClose={() => setLinkOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.linkDialog, { backgroundColor: theme.colors.surface }]}>
            <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: 16 }}>为当前段落添加链接</Text>
            <TextInput autoCapitalize="none" autoCorrect={false} keyboardType="url" value={linkUrl} onChangeText={setLinkUrl} placeholder="https://… 或站内路径" placeholderTextColor={theme.colors.textMuted} style={[styles.linkInput, { color: theme.colors.text, borderColor: theme.colors.border }]} />
            <View style={styles.modalActions}><Pressable onPress={() => setLinkOpen(false)}><Text style={{ color: theme.colors.textMuted }}>取消</Text></Pressable><Pressable onPress={() => { const value = linkUrl.trim(); if (!value || /^(javascript|data|file):/iu.test(value)) return; const href = value.startsWith('/') || value.startsWith('#') ? value : /^https?:\/\//iu.test(value) ? value : `https://${value}`; commit(toggleRichTextMark(current, activeBlock, 'link', href)); setLinkOpen(false) }}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>应用到段落</Text></Pressable></View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

function ToolbarButton({ label, onPress, disabled = false, strong = false, italic = false }: { label: string; onPress: () => void; disabled?: boolean; strong?: boolean; italic?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.toolbarButton, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface, opacity: disabled ? 0.45 : 1 }]}><Text style={{ color: theme.colors.text, fontSize: 12, fontWeight: strong ? '800' : '600', fontStyle: italic ? 'italic' : 'normal' }}>{label}</Text></Pressable>
}

const styles = StyleSheet.create({
  toolbar: { gap: 4, paddingVertical: 5, paddingHorizontal: 0 },
  toolbarButton: { minHeight: 38, minWidth: 30, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 6 },
  document: { minHeight: 116, paddingVertical: 5, gap: 4 },
  block: { gap: 2, marginBottom: 2 },
  inlineInput: { minHeight: 38, paddingHorizontal: 0, paddingVertical: 6, fontSize: 15, lineHeight: 22, textAlignVertical: 'top' },
  singleParagraph: { minHeight: 106 },
  inlineImageRow: { gap: 5, alignItems: 'flex-start' },
  inlineImage: { width: '100%', height: 180, backgroundColor: '#7772' },
  quote: { borderLeftWidth: 3, paddingLeft: 8, marginVertical: 4 },
  list: { gap: 4 },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  listItem: { flex: 1 },
  rule: { height: 1, marginVertical: 8 },
  removeBlock: { alignSelf: 'flex-end', minHeight: 32, justifyContent: 'center', paddingHorizontal: 6 },
  preservedNode: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, padding: 9, marginVertical: 3 },
  modalBackdrop: { flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 24 },
  linkDialog: { padding: 18, borderRadius: 10, gap: 16 },
  linkInput: { minHeight: 44, borderWidth: 1, borderRadius: 6, paddingHorizontal: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 20, minHeight: 40 },
})
