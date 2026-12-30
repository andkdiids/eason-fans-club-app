import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import React from 'react'
import Renderer, { act } from 'react-test-renderer'
import ts from 'typescript'
import * as media from '../src/lib/comment-media'

test('reply media renders text, multiple photos, and a distinct sticker; one failed image keeps the rest', async t => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const source = readFileSync(new URL('../src/components/CommentContent.tsx', import.meta.url), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
  const imports: Record<string, unknown> = {
    react: React,
    'react/jsx-runtime': await import('react/jsx-runtime'),
    'react-native': {
      Image: 'image', Modal: 'modal', Pressable: 'button', Text: 'text', View: 'view',
      StyleSheet: { create: (v: object) => v }, useWindowDimensions: () => ({ width: 400 }),
    },
    '@/src/lib/comment-media': media,
    '@/src/theme': { useAppTheme: () => ({ colors: {} }) },
  }
  const module = { exports: {} as { CommentContent: React.ComponentType<{ content: string; stickerUrl: string }> } }
  runInNewContext(js, { module, exports: module.exports, require: (name: string) => imports[name] })
  let tree!: Renderer.ReactTestRenderer
  await act(async () => {
    tree = Renderer.create(React.createElement(module.exports.CommentContent, {
      content: '前[[content-image:/cos/a.png]]中[[content-image:/cos/b.webp]]后',
      stickerUrl: '/cos/sticker.gif',
    }))
  })
  t.after(async () => { await act(async () => tree.unmount()) })
  const imgs = () => tree.root.findAllByType('image' as React.ElementType)
  assert.deepEqual(imgs().map(node => node.props.source.uri), [
    'https://media.ecfc.fans/media/a.png', 'https://media.ecfc.fans/media/b.webp', 'https://media.ecfc.fans/media/sticker.gif',
  ])
  assert.ok(tree.root.findByProps({ accessibilityLabel: '表情包' }).props.disabled)
  const buttons = tree.root.findAllByProps({ accessibilityLabel: '查看评论图片' })
  await act(async () => buttons[0].props.onPress())
  assert.equal(tree.root.findByProps({ accessibilityLabel: '评论原图' }).props.source.uri, 'https://media.ecfc.fans/media/a.png')
  const named = (text: string) => tree.root.findAllByType('button' as React.ElementType).find(node => node.findAllByType('text' as React.ElementType).some(label => label.children[0] === text))
  await act(async () => named('下一张')?.props.onPress())
  assert.equal(tree.root.findByProps({ accessibilityLabel: '评论原图' }).props.source.uri, 'https://media.ecfc.fans/media/b.webp')
  await act(async () => named('关闭')?.props.onPress())
  await act(async () => imgs()[0].props.onError())
  assert.ok(tree.root.findByProps({ accessibilityLabel: '图片加载失败' }))
  assert.equal(imgs().length, 2)
  const text = tree.root.findAllByType('text' as React.ElementType).flatMap(node => node.children)
  for (const copy of ['前', '中', '后']) assert.ok(text.includes(copy))
})

test('actual CommentContent uses compact dimensions, finite variant fallback, explicit retry, and original viewer', async t => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const source = readFileSync(new URL('../src/components/CommentContent.tsx', import.meta.url), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
  const imports: Record<string, unknown> = {
    react: React, 'react/jsx-runtime': await import('react/jsx-runtime'),
    'react-native': { Image: 'image', Modal: 'modal', Pressable: 'button', Text: 'text', View: 'view', StyleSheet: { create: (v: object) => v }, useWindowDimensions: () => ({ width: 400 }) },
    '@/src/lib/comment-media': media, '@/src/theme': { useAppTheme: () => ({ colors: {} }) },
  }
  const module = { exports: {} as { CommentContent: React.ComponentType<{ content: string }> } }
  runInNewContext(js, { module, exports: module.exports, require: (name: string) => imports[name] })
  let tree!: Renderer.ReactTestRenderer
  await act(async () => { tree = Renderer.create(React.createElement(module.exports.CommentContent, { content: '图\n[[content-image:/cos/content/u/f/source.webp]]' })) })
  t.after(async () => { await act(async () => tree.unmount()) })
  const img = () => tree.root.findAllByType('image' as React.ElementType)[0]
  const original = 'https://media.ecfc.fans/media/content/u/f/source.webp'
  assert.equal(img().props.source.uri, original.replace('source.webp','thumb-md.webp'))
  await act(async () => img().props.onError())
  assert.equal(img().props.source.uri, original)
  await act(async () => img().props.onError())
  const retry = tree.root.findByProps({accessibilityLabel:'图片加载失败'})
  assert.equal(retry.props.disabled,false)
  await act(async () => retry.props.onPress())
  assert.equal(img().props.source.uri, original.replace('source.webp','thumb-md.webp'))
  assert.equal(img().props.source.cache,'reload')
  await act(async () => img().props.onLoad({nativeEvent:{source:{width:3000,height:6000}}}))
  const photo = tree.root.findByProps({accessibilityLabel:'查看评论图片'})
  assert.equal(photo.props.style[1].width,66)
  assert.equal(photo.props.style[1].height,132)
  await act(async () => photo.props.onPress())
  const viewer=()=>tree.root.findByProps({accessibilityLabel:'评论原图'})
  assert.equal(viewer().props.source.uri,original)
  await act(async () => viewer().props.onError())
  await act(async () => tree.root.findByProps({accessibilityLabel:'重新加载评论原图'}).props.onPress())
  assert.equal(viewer().props.source.uri,original)
  assert.equal(viewer().props.source.cache,'reload')
})
