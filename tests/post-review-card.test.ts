import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/components/PostReviewCard.tsx', import.meta.url), 'utf8')
const detail = readFileSync(new URL('../app/admin/reviews/[id].tsx', import.meta.url), 'utf8')
const mock = { exports: {} as { postReviewSwipe: (x: number, width: number, y?: number) => string | null } }
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
  module: mock, exports: mock.exports, require: () => ({ StyleSheet: { create: (styles: unknown) => styles } }),
})

test('post review requires the distance threshold in either direction', () => {
  const swipe = mock.exports.postReviewSwipe
  assert.equal(swipe(111, 400), null)
  assert.equal(swipe(-111, 400), null)
  assert.equal(swipe(113, 400), 'APPROVE')
  assert.equal(swipe(-113, 400), 'REJECT')
  assert.equal(swipe(130, 400, 95), null)
  assert.equal(swipe(-130, 400, 90), null)
  assert.equal(swipe(130, 400, 20), 'APPROVE')
  assert.equal(swipe(79, 260), null)
  assert.match(source, /x\.set\(withSpring\(0/)
})

test('the card and vertical content scroll take priority over the pager within their own regions', () => {
  assert.match(source, /gesture\.blocksExternalGesture\(pagerGesture\)/)
  assert.match(source, /requireExternalGestureToFail\(gesture\)/)
  assert.match(source, /bodyScroll\.blocksExternalGesture\(pagerGesture\)/)
  assert.match(source, /failOffsetY/)
  assert.match(source, /withTiming/)
  assert.match(source, /resizeMode="contain"/)
  assert.match(source, /图片加载失败/)
  assert.match(detail, /postAccess\.scope && pendingPost[\s\S]*<PostReviewDeck/)
})
