import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/components/PostReviewCard.tsx', import.meta.url), 'utf8')
const detail = readFileSync(new URL('../app/admin/reviews/[id].tsx', import.meta.url), 'utf8')
const mock = { exports: {} as { postReviewSwipe: (x: number, width: number) => string | null } }
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
  module: mock, exports: mock.exports, require: () => ({ StyleSheet: { create: (styles: unknown) => styles } }),
})

test('post review requires the distance threshold in either direction', () => {
  const swipe = mock.exports.postReviewSwipe
  assert.equal(swipe(111, 400), null)
  assert.equal(swipe(-111, 400), null)
  assert.equal(swipe(113, 400), 'APPROVE')
  assert.equal(swipe(-113, 400), 'REJECT')
  assert.equal(swipe(79, 260), null)
  assert.match(source, /x\.set\(withSpring\(0/)
})

test('the card and multi-image gesture take priority over the pager within their own regions', () => {
  assert.match(source, /gesture\.blocksExternalGesture\(pagerGesture\)/)
  assert.match(source, /blocksExternalGesture\(gesture\)/)
  assert.match(source, /photos\.blocksExternalGesture\(pagerGesture\)/)
  assert.match(source, /failOffsetY/)
  assert.match(source, /withTiming/)
  assert.match(source, /resizeMode="contain"/)
  assert.match(source, /图片加载失败/)
  assert.match(detail, /postAccess\.scope && pendingPost[\s\S]*<PostReviewDeck/)
})
