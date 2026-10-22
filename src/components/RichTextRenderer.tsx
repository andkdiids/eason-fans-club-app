import { Image, StyleSheet, Text, View } from 'react-native'
import type { ReactNode } from 'react'
import { resolveMediaUrl } from '@/src/lib/media-url'
import type { RichTextContent, RichTextMark, RichTextNode } from '@/src/types/post'
import { useAppTheme } from '@/src/theme'

type RichTextRendererProps = {
  content?: RichTextContent | null
  fallbackText?: string
}

function attrString(node: RichTextNode, key: string) {
  const value = node.attrs?.[key]
  return typeof value === 'string' ? value : null
}

function marksFor(marks: RichTextMark[] | undefined) {
  const stylesForMarks: Record<string, string | number | boolean>[] = []
  for (const mark of marks || []) {
    if (mark.type === 'bold') stylesForMarks.push({ fontWeight: '700' })
    if (mark.type === 'italic') stylesForMarks.push({ fontStyle: 'italic' })
    if (mark.type === 'strike') stylesForMarks.push({ textDecorationLine: 'line-through' })
    if (mark.type === 'code') stylesForMarks.push({ fontFamily: 'monospace' })
    if (mark.type === 'link') stylesForMarks.push({ color: '#2563eb', textDecorationLine: 'underline' })
    if (mark.type === 'fontSize') {
      const token = mark.attrs?.token
      const fontSize = token === 'small' ? 13 : token === 'large' ? 18 : token === 'title' ? 22 : token === 'normal' ? 15 : null
      if (fontSize) stylesForMarks.push({ fontSize })
    }
    if (mark.type === 'textColor') {
      const colors: Record<string, string> = { gray: '#64748b', red: '#dc2626', orange: '#ea580c', yellow: '#ca8a04', green: '#16a34a', cyan: '#0891b2', blue: '#2563eb', purple: '#9333ea', pink: '#db2777' }
      const token = mark.attrs?.token
      if (typeof token === 'string' && colors[token]) stylesForMarks.push({ color: colors[token] })
    }
  }
  return stylesForMarks
}

function inlineChildren(nodes: RichTextNode[] | undefined, theme: ReturnType<typeof useAppTheme>): ReactNode[] {
  return (nodes || []).map((node, index) => {
    if (node.type === 'text') {
      return (
        <Text key={`${node.type}-${index}`} style={marksFor(node.marks)}>
          {node.text || ''}
        </Text>
      )
    }
    if (node.type === 'hardBreak') return <Text key={`${node.type}-${index}`}>{'\n'}</Text>
    if (node.type === 'image') return <Text key={`${node.type}-${index}`}>{`[${attrString(node, 'alt') || '图片'}]`}</Text>
    if (node.type === 'postReference' || node.type === 'userMention' || node.type === 'musicReference' || node.type === 'activityReference' || node.type === 'materialReference') {
      const label = attrString(node, 'title') || attrString(node, 'displayName') || attrString(node, 'titleSnapshot') || attrString(node, 'name')
      return <Text key={`${node.type}-${index}`} style={{ color: theme.colors.accent }}>{label || '引用内容'}</Text>
    }
    return <Text key={`${node.type}-${index}`}>{node.text || ''}</Text>
  })
}

function renderNode(node: RichTextNode, index: number, theme: ReturnType<typeof useAppTheme>): ReactNode {
  if (node.type === 'image') {
    const uri = resolveMediaUrl(attrString(node, 'src'))
    if (!uri) return null
    return <Image key={`${node.type}-${index}`} accessibilityLabel={attrString(node, 'alt') || '帖子图片'} resizeMode="contain" source={{ uri }} style={styles.image} />
  }

  if (node.type === 'text' || node.type === 'hardBreak') {
    return <Text key={`${node.type}-${index}`} style={marksFor(node.marks)}>{node.text || (node.type === 'hardBreak' ? '\n' : '')}</Text>
  }

  if (node.type === 'paragraph') {
    const images = (node.content || []).filter((item) => item.type === 'image')
    return (
      <View key={`${node.type}-${index}`} style={styles.block}>
        <Text style={[styles.paragraph, { color: theme.colors.text }]}>{inlineChildren(node.content?.filter((item) => item.type !== 'image'), theme)}</Text>
        {images.map((image, imageIndex) => renderNode(image, imageIndex, theme))}
      </View>
    )
  }

  if (node.type === 'heading') {
    const level = attrString(node, 'level')
    const fontSize = level === '1' ? 22 : level === '2' ? 19 : 17
    return <Text key={`${node.type}-${index}`} style={[styles.heading, { color: theme.colors.text, fontSize }]}>{inlineChildren(node.content, theme)}</Text>
  }

  if (node.type === 'blockquote') {
    return <View key={`${node.type}-${index}`} style={[styles.quote, { borderColor: theme.colors.accent }]}>{(node.content || []).map((child, childIndex) => renderNode(child, childIndex, theme))}</View>
  }

  if (node.type === 'codeBlock') {
    return <Text key={`${node.type}-${index}`} style={[styles.code, { color: theme.colors.text, backgroundColor: theme.colors.surfaceMuted }]}>{(node.content || []).map((child) => child.text || '').join('')}</Text>
  }

  if (node.type === 'bulletList' || node.type === 'orderedList') {
    return <View key={`${node.type}-${index}`} style={styles.list}>{(node.content || []).map((child, childIndex) => <View key={`${child.type}-${childIndex}`} style={styles.listRow}><Text style={[styles.bullet, { color: theme.colors.accent }]}>{node.type === 'orderedList' ? `${childIndex + 1}.` : '•'}</Text><View style={styles.listContent}>{(child.content || []).map((grandchild, grandchildIndex) => renderNode(grandchild, grandchildIndex, theme))}</View></View>)}</View>
  }

  if (node.type === 'horizontalRule') return <View key={`${node.type}-${index}`} style={[styles.rule, { backgroundColor: theme.colors.border }]} />
  return <View key={`${node.type}-${index}`}>{(node.content || []).map((child, childIndex) => renderNode(child, childIndex, theme))}</View>
}

export function RichTextRenderer({ content, fallbackText }: RichTextRendererProps) {
  const theme = useAppTheme()
  if (!content) return <Text style={[styles.paragraph, { color: theme.colors.text }]}>{fallbackText || ''}</Text>
  return <View>{content.content.map((node, index) => renderNode(node, index, theme))}</View>
}

const styles = StyleSheet.create({
  block: { marginBottom: 10 },
  paragraph: { fontSize: 15, lineHeight: 24 },
  heading: { fontWeight: '700', marginBottom: 10 },
  image: { width: '100%', height: 220, marginTop: 8, marginBottom: 8 },
  quote: { borderLeftWidth: 3, paddingLeft: 12, marginVertical: 8 },
  code: { padding: 12, fontFamily: 'monospace', fontSize: 13, lineHeight: 20 },
  list: { gap: 6, marginVertical: 6 },
  listRow: { flexDirection: 'row', gap: 8 },
  bullet: { width: 18, fontSize: 15, lineHeight: 24 },
  listContent: { flex: 1 },
  rule: { height: 1, marginVertical: 12 },
})
