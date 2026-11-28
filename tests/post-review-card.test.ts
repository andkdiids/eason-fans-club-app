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

test('buttons and swipe share a guarded decision path with immediate approval and conflict refresh', () => {
  assert.match(detail, /onDecision=\{requestPostDecision\}/)
  assert.match(detail, /onPress=\{\(\) => requestPostDecision\('APPROVE'\)\}/)
  assert.match(detail, /onPress=\{\(\) => requestPostDecision\('REJECT'\)\}/)
  assert.match(detail, /decision === 'APPROVE'\) void decide\(decision\)/)
  assert.match(detail, /busyRef\.current = true[\s\S]*await adminReviewsApi\.decide\(item\.id/)
  assert.match(detail, /cause\.status === 409[\s\S]*await load\(item\.id, true\)/)
  assert.match(detail, /cause\.status === 401 \|\| cause\.status === 403[\s\S]*setItem\(null\)/)
  assert.match(detail, /if \(pendingPost\) \{ moveNext = true; setExit\(decision\) \}/)
})
