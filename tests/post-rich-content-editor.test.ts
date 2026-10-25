import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appendRichTextBlock, appendRichTextImage, emptyRichContent, isRichTextContent, plainTextToRichContent, removeRichTextBlock, removeRichTextImage, richContentToPlainText, richTextImageSources, setRichTextBlockType, toggleRichTextMark, updateRichTextNode, wrapRichTextBlock } from '@/src/lib/rich-content-editor'
import type { RichTextContent } from '@/src/types/post'

test('plain content converts to a Web-compatible document and line breaks are retained', () => {
  const rich = plainTextToRichContent('第一段\n同段第二行\n\n第二段')
  assert.equal(rich.type, 'doc')
  assert.equal(rich.content.length, 2)
  assert.equal(richContentToPlainText(rich), '第一段\n同段第二行\n第二段')
})

test('round trip preserves Web marks, block nodes, media and structured references', () => {
  const source = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '标题', marks: [{ type: 'bold' }] }] },
      { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: '引用', marks: [{ type: 'link', attrs: { href: 'https://example.com' } }] }] }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '项目' }] }] }] },
      { type: 'paragraph', content: [{ type: 'image', attrs: { src: 'https://img.example/image.webp', alt: '原图' } }, { type: 'postReference', attrs: { postId: 'p1', title: '引用帖子' } }] },
    ],
  } as RichTextContent
  assert.equal(isRichTextContent(source), true)
  assert.deepEqual(source.content[0], { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '标题', marks: [{ type: 'bold' }] }] })
  assert.equal(richContentToPlainText(source), '标题\n引用\n项目')
})

test('editing and formatting a text segment preserves its surrounding document nodes', () => {
  const rich = plainTextToRichContent('keep this')
  const edited = updateRichTextNode(rich, [0, 0], (node) => ({ ...node, text: 'keep this edited' }))
  const formatted = toggleRichTextMark(edited, 0, 'bold')
  assert.equal(richContentToPlainText(formatted), 'keep this edited')
  assert.deepEqual(formatted.content[0]?.content?.[0]?.marks, [{ type: 'bold' }])
})

test('mobile editor block operations serialize to the supported Server JSON shape', () => {
  const rich = emptyRichContent()
  const heading = setRichTextBlockType(rich, 0, 'heading', 2)
  const quoted = wrapRichTextBlock(heading, 0, 'blockquote')
  const secondParagraph = appendRichTextBlock(quoted)
  const listed = wrapRichTextBlock(secondParagraph, 1, 'orderedList')
  const withImage = appendRichTextImage(listed, 'https://img.example/new.webp')
  assert.equal(withImage.type, 'doc')
  assert.ok(withImage.content.every((node) => typeof node.type === 'string'))
  assert.equal(richContentToPlainText(withImage), '')
  assert.equal(removeRichTextBlock(withImage, 0).content.length, 2)
})

test('web-like mixed content edits without losing marks, multiple media, emoji or references', () => {
  const source: RichTextContent = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '标题 Eason 🎵', marks: [{ type: 'bold' }] }] },
      { type: 'paragraph', content: [
        { type: 'text', text: '中文 English ', marks: [{ type: 'italic' }, { type: 'strike' }] },
        { type: 'text', text: '链接', marks: [{ type: 'link', attrs: { href: 'https://example.com' } }] },
        { type: 'hardBreak' },
        { type: 'image', attrs: { src: 'https://cdn.example/one.webp', alt: '一' } },
        { type: 'image', attrs: { src: 'https://cdn.example/two.webp', alt: '二' } },
        { type: 'musicReference', attrs: { title: '歌曲' } },
      ] },
      { type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '列表' }] }] }] },
    ],
  }
  const updated = updateRichTextNode(source, [1, 0], (node) => ({ ...node, text: '中文 English 修改' }))
  assert.equal(updated.content[0]?.content?.[0]?.text, '标题 Eason 🎵')
  assert.deepEqual(updated.content[1]?.content?.[0]?.marks, [{ type: 'italic' }, { type: 'strike' }])
  assert.equal(richTextImageSources(updated).size, 2)
  assert.equal(updated.content[1]?.content?.[5]?.type, 'musicReference')
  assert.equal(updated.content[2]?.type, 'orderedList')
})

test('inline image cache and removal preserve other structured nodes', () => {
  const document = appendRichTextImage(plainTextToRichContent('文字'), 'https://cdn.example/photo.webp')
  assert.deepEqual([...richTextImageSources(document)], ['https://cdn.example/photo.webp'])
  const removed = removeRichTextImage(document, 'https://cdn.example/photo.webp')
  assert.deepEqual([...richTextImageSources(removed)], [])
  assert.equal(richContentToPlainText(removed), '文字')
})
