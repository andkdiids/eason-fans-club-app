import type { RichTextContent, RichTextNode } from '@/src/types/post'

export function emptyRichContent(): RichTextContent {
  return { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '' }] }] }
}

export function isRichTextContent(value: unknown): value is RichTextContent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const document = value as Record<string, unknown>
  return document.type === 'doc' && Array.isArray(document.content)
}

export function plainTextToRichContent(text: string): RichTextContent {
  const paragraphs = text.split(/\n{2,}/u)
  return {
    type: 'doc',
    content: paragraphs.map((paragraph) => ({
      type: 'paragraph',
      content: paragraph.split('\n').flatMap((line, index) => [
        ...(index ? [{ type: 'hardBreak' } as RichTextNode] : []),
        ...(line ? [{ type: 'text', text: line } as RichTextNode] : []),
      ]),
    })),
  }
}

function plainTextFromNode(node: RichTextNode): string {
  if (node.type === 'text') return node.text || ''
  if (node.type === 'hardBreak') return '\n'
  if (node.type === 'image' || node.type.endsWith('Reference') || node.type === 'userMention') return ''
  return (node.content || []).map(plainTextFromNode).join('')
}

export function richContentToPlainText(document: RichTextContent): string {
  return document.content.map(plainTextFromNode).join('\n').trim()
}

function updateAtPath(nodes: RichTextNode[], path: number[], update: (node: RichTextNode) => RichTextNode): RichTextNode[] {
  const [index, ...rest] = path
  if (index === undefined || !nodes[index]) return nodes
  return nodes.map((node, currentIndex) => {
    if (currentIndex !== index) return node
    if (rest.length === 0) return update(node)
    return { ...node, content: updateAtPath(node.content || [], rest, update) }
  })
}

export function updateRichTextNode(document: RichTextContent, path: number[], update: (node: RichTextNode) => RichTextNode): RichTextContent {
  if (!path.length) return document
  return { ...document, content: updateAtPath(document.content, path, update) }
}

function updateTextNodes(node: RichTextNode, update: (text: RichTextNode) => RichTextNode): RichTextNode {
  if (node.type === 'text') return update(node)
  if (!node.content) return node
  return { ...node, content: node.content.map((child) => updateTextNodes(child, update)) }
}

function findTextNodes(node: RichTextNode): RichTextNode[] {
  if (node.type === 'text') return [node]
  return (node.content || []).flatMap(findTextNodes)
}

export function toggleRichTextMark(document: RichTextContent, blockIndex: number, type: 'bold' | 'italic' | 'strike' | 'link', href?: string): RichTextContent {
  const block = document.content[blockIndex]
  if (!block) return document
  const shouldRemove = type !== 'link' && findTextNodes(block).some((node) => node.marks?.some((mark) => mark.type === type))
  const update = (node: RichTextNode) => {
    const marks = [...(node.marks || [])].filter((mark) => mark.type !== type)
    if (!shouldRemove) marks.push(type === 'link' ? { type, attrs: { href: href || '' } } : { type })
    return { ...node, ...(marks.length ? { marks } : { marks: undefined }) }
  }
  return { ...document, content: document.content.map((item, index) => index === blockIndex ? updateTextNodes(item, update) : item) }
}

export function setRichTextBlockType(document: RichTextContent, blockIndex: number, type: 'paragraph' | 'heading', level: 1 | 2 | 3 = 2): RichTextContent {
  const block = document.content[blockIndex]
  if (!block || !['paragraph', 'heading'].includes(block.type)) return document
  const next: RichTextNode = type === 'heading'
    ? { ...block, type, attrs: { ...(block.attrs || {}), level } }
    : { ...block, type, attrs: undefined }
  return { ...document, content: document.content.map((item, index) => index === blockIndex ? next : item) }
}

export function wrapRichTextBlock(document: RichTextContent, blockIndex: number, type: 'blockquote' | 'bulletList' | 'orderedList'): RichTextContent {
  const block = document.content[blockIndex]
  if (!block) return document
  const wrapped: RichTextNode = type === 'blockquote'
    ? { type, content: [block] }
    : { type, content: [{ type: 'listItem', content: [block] }] }
  return { ...document, content: document.content.map((item, index) => index === blockIndex ? wrapped : item) }
}

export function appendRichTextBlock(document: RichTextContent, type: 'paragraph' | 'horizontalRule' = 'paragraph'): RichTextContent {
  const next = type === 'paragraph'
    ? { type, content: [{ type: 'text', text: '' }] }
    : { type }
  return { ...document, content: [...document.content, next] }
}

export function appendRichTextImage(document: RichTextContent, src: string): RichTextContent {
  const content = [...document.content]
  const lastIndex = content.length - 1
  const last = content[lastIndex]
  if (last?.type === 'paragraph') {
    const image = { type: 'image', attrs: { src, alt: '帖子图片' } }
    content[lastIndex] = { ...last, content: [...(last.content || []), image] }
  } else {
    content.push({ type: 'paragraph', content: [{ type: 'image', attrs: { src, alt: '帖子图片' } }] })
  }
  return { ...document, content }
}

export function removeRichTextBlock(document: RichTextContent, blockIndex: number): RichTextContent {
  const content = document.content.filter((_, index) => index !== blockIndex)
  return { ...document, content: content.length ? content : emptyRichContent().content }
}

function removeImageNodes(nodes: RichTextNode[], src: string): RichTextNode[] {
  return nodes.flatMap((node) => {
    if (node.type === 'image' && node.attrs?.src === src) return []
    if (!node.content) return [node]
    const content = removeImageNodes(node.content, src)
    return [{ ...node, content }]
  })
}

export function removeRichTextImage(document: RichTextContent, src: string): RichTextContent {
  return { ...document, content: removeImageNodes(document.content, src) }
}

export function richTextImageSources(document: RichTextContent | null | undefined): Set<string> {
  const sources = new Set<string>()
  const visit = (node: RichTextNode) => {
    if (node.type === 'image' && typeof node.attrs?.src === 'string') sources.add(node.attrs.src)
    node.content?.forEach(visit)
  }
  document?.content.forEach(visit)
  return sources
}
