import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

// Exercise the actual recorder with the installed native API surface. In
// particular ParagraphBuilder intentionally does NOT implement dispose().
function loadRecorder(failFonts = false) {
  const painted: { text: string; size: number }[] = []
  const rotations: number[] = []
  const avatars: { x: number; y: number; width: number; height: number }[] = []
  const canvas = { save() {}, restore() {}, translate() {}, scale() {}, drawRect() {}, drawCircle() {}, drawPath() {}, clipPath() {}, drawImageRect(_image: unknown, _source: unknown, target: { x: number; y: number; width: number; height: number }) { avatars.push(target) }, rotate(angle: number) { rotations.push(angle) } }
  const noop = () => undefined
  const Skia = {
    Color: (value: string) => value,
    XYWHRect: (x: number, y: number, width: number, height: number) => ({ x, y, width, height }),
    Paint: () => ({ setColor: noop, setAlphaf: noop, setStyle: noop, setStrokeWidth: noop, setAntiAlias: noop }),
    Path: { Make: () => ({ moveTo: noop, lineTo: noop, close: noop, addCircle: noop, dispose: noop }) },
    PictureRecorder: () => ({ beginRecording: () => canvas, finishRecordingAsPicture: () => ({ dispose: noop }) }),
    ParagraphBuilder: { Make: (paragraphStyle: { maxLines: number }) => {
      if (failFonts) throw new Error('font provider unavailable')
      let text = ''
      let style = { fontSize: 14 }
      let width = 1
      return {
        pushStyle(next: typeof style) { style = next }, pop: noop,
        addText(value: string) { text = value },
        build: () => ({
          layout(value: number) { width = value },
          getHeight: () => Math.min(paragraphStyle.maxLines, Math.max(1, Math.ceil(text.length * style.fontSize / width))) * style.fontSize * 1.38,
          getMaxIntrinsicWidth: () => text.length * style.fontSize,
          getLineMetrics: () => Array.from({ length: Math.min(paragraphStyle.maxLines, Math.max(1, Math.ceil(text.length * style.fontSize / width))) }, () => ({})),
          paint() { painted.push({ text, size: style.fontSize }) }, dispose: noop,
        }),
      }
    } },
  }
  const cache = new Map<string, { exports: Record<string, unknown> }>()
  const load = (filename: string): Record<string, unknown> => {
    const found = cache.get(filename)
    if (found) return found.exports
    const module = { exports: {} }
    cache.set(filename, module)
    const code = ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
    const requireModule = (id: string) => {
      if (id === '@shopify/react-native-skia') return { Skia, ClipOp: { Intersect: 0 }, TextAlign: { Left: 0, Right: 1, Center: 2 }, ImageFormat: { PNG: 0 }, PaintStyle: { Fill: 0, Stroke: 1 } }
      if (id === 'expo-file-system') return { File: class {}, Paths: {} }
      if (id === '@/src/lib/prescription-avatar') return { acquirePrescriptionAvatar: async () => null }
      if (id.startsWith('@/')) return load(path.join(process.cwd(), id.slice(2) + '.ts'))
      throw new Error('Unexpected renderer dependency ' + id)
    }
    runInNewContext(code, { require: requireModule, module, exports: module.exports, __DEV__: false, console })
    return module.exports
  }
  const recorder = load(path.join(process.cwd(), 'src/lib/prescription-export.ts')).recordPrescriptionArtwork as (draw: unknown, forcedLayout?: unknown, identity?: { uid?: number | null; nickname?: string | null }, spec?: unknown, avatar?: { width: () => number; height: () => number }) => { spec: { paperRotation: number }; picture: unknown }
  return { recorder, painted, rotations, avatars }
}

test('native-shaped paragraph builder without dispose renders paper-local nickname and padded UID', () => {
  const { recorder, painted, rotations } = loadRecorder()
  const title = '还有什么可以送给你'
  const result = recorder({ id: 'fixture', dateKey: '2026-10-27', points: 22, lyric: { songTitle: title, text: '固定设计画布回归测试正文' } }, undefined, { uid: 8, nickname: '小熊' })
  assert.ok(result.picture)
  for (const text of ['私家E院 ECFC', '小熊', 'UID 00008', title, '「固定设计画布回归测试正文」', '挂号费 +22', '2026.10.27']) assert.ok(painted.some((item) => item.text === text), text)
  assert.equal(painted.filter((item) => item.text === title).length, 1)
  assert.ok(painted.find((item) => item.text === title)!.size > 24)
  assert.ok(rotations.includes(result.spec.paperRotation))
})

test('a real renderer font failure stays a recoverable error and never becomes a fake successful artwork', () => {
  const { recorder } = loadRecorder(true)
  assert.throws(() => recorder({ dateKey: '2026-10-27', points: 20, lyric: { songTitle: '测试', text: '正文' } }), (error: unknown) => (error as { stage?: string }).stage === 'FONT_LOAD_FAILED')
})

test('the real recorder draws the current avatar inside the rotated paper coordinate space', () => {
  const { recorder, avatars, rotations } = loadRecorder()
  const result = recorder({ dateKey: '2026-10-27', points: 22, lyric: { songTitle: '测试', text: '正文' } }, undefined, { uid: 8, nickname: 'Andkdiids' }, undefined, { width: () => 240, height: () => 180 })
  assert.ok(rotations.includes(result.spec.paperRotation))
  assert.deepEqual(avatars, [{ x: 558, y: 79, width: 56, height: 56 }])
})

test('long prescription body is fitted from all lines rather than accepted after maxLines truncation', () => {
  const { recorder, painted } = loadRecorder()
  const body = '长文案完整保留'.repeat(12)
  recorder({ id: 'long-body', dateKey: '2026-10-27', points: 16, lyric: { songTitle: '测试', text: body } })
  const quote = painted.find((item) => item.text === `「${body}」`)
  assert.ok(quote)
  assert.ok(quote.size < 44)
})
