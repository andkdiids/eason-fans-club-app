import assert from 'node:assert/strict'
import test from 'node:test'
import { createCellPatches, applyCellPatches, pushHistory, MAX_HISTORY_ENTRIES, type HistoryEntry } from '../src/features/beethoven/core/history'
import { defaultBeadSettings, createDefaultLayerStack, normalizeBeadProjectData } from '../src/features/beethoven/core/compat'
import { floodFill } from '../src/features/beethoven/core/grid'
import { generatePatternFromPixels, cropRectangle } from '../src/features/beethoven/core/generation'
import { getCellIndex } from '../src/features/beethoven/core/canvas-coordinates'
import { paletteColor } from '../src/features/beethoven/core/color'
import { patternCellSize, safeRenderScale } from '../src/features/beethoven/core/render-metrics'
import { EMPTY_CELL, CURRENT_BEAD_PROJECT_VERSION } from '../src/features/beethoven/core/types'

const red = paletteColor('MARD', '221', 'R1', '红', '#FF0000')
const green = paletteColor('MARD', '221', 'G1', '绿', '#00FF00')
const palette = [red, green]

test('the Web-compatible pixel conversion preserves color matching and transparent cells', () => {
  const settings = { ...defaultBeadSettings, width: 2, height: 2, maxColors: 0 as const, cleanupThreshold: 0 as const, whiteAsEmpty: true, removeBackground: false, dithering: 'none' as const }
  const result = generatePatternFromPixels(
    [red.rgb, green.rgb, { r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 }],
    [false, false, false, true],
    settings,
    palette,
  )
  assert.deepEqual(result.cells, [0, 1, EMPTY_CELL, EMPTY_CELL])
  assert.equal(result.width, 2)
  assert.equal(result.height, 2)
  assert.equal(result.palette.length, 2)
  assert.throws(() => generatePatternFromPixels([red.rgb], [false], settings, palette), /采样尺寸/)
})

test('image crop matches the selected aspect ratio and remains in source bounds', () => {
  const settings = { ...defaultBeadSettings, cropRatio: '1:1' as const, cropZoom: 1, cropX: 0, cropY: 0 }
  assert.deepEqual(cropRectangle(400, 200, 29, 29, settings), { originX: 100, originY: 0, width: 200, height: 200 })
  const zoomed = cropRectangle(400, 200, 29, 29, { ...settings, cropZoom: 2, cropX: 100 })
  assert.deepEqual(zoomed, { originX: 300, originY: 0, width: 200, height: 200 })
})

test('Web v1 and v2 project JSON normalizes to the same editable v2 grid model', () => {
  const base = {
    tool: 'beads',
    settings: { ...defaultBeadSettings, width: 2, height: 1 },
    pattern: { width: 2, height: 1, palette, cells: [0, EMPTY_CELL] },
    completed: [0, 0, 7],
    layers: createDefaultLayerStack(),
  }
  const v2 = normalizeBeadProjectData({ ...base, version: 2 })
  assert.ok(v2)
  assert.equal(v2.version, CURRENT_BEAD_PROJECT_VERSION)
  assert.deepEqual(v2.pattern.cells, [0, EMPTY_CELL])
  assert.deepEqual(v2.completed, [0])

  const v1 = normalizeBeadProjectData({ ...base, version: 1, pattern: { width: 1, height: 1, palette, cells: [1] } })
  assert.ok(v1)
  assert.equal(v1.version, CURRENT_BEAD_PROJECT_VERSION)
  assert.deepEqual(v1.pattern.cells, [1])
  assert.equal(normalizeBeadProjectData({ ...base, version: 2, pattern: { ...base.pattern, cells: [999] } }), null)
})

test('flood fill changes only four-connected cells and is undoable with cell patches', () => {
  const before = [0, 0, 1, 0, 1, 0, 0, 0, 1]
  const after = floodFill(before, 3, 3, 0, 2)
  assert.deepEqual(after, [2, 2, 1, 2, 1, 0, 2, 2, 1])
  const patches = createCellPatches(before, after)
  assert.deepEqual(applyCellPatches(after, patches, 'undo'), before)
  assert.deepEqual(applyCellPatches(before, patches, 'redo'), after)
})

test('cell hit testing maps the transformed viewport to project cells', () => {
  assert.equal(getCellIndex(100, 50, 100, 50, 2, 2, 2, 10), 0)
  assert.equal(getCellIndex(139, 89, 100, 50, 2, 2, 2, 10), 3)
  assert.equal(getCellIndex(140, 90, 100, 50, 2, 2, 2, 10), -1)
  assert.equal(getCellIndex(99, 50, 100, 50, 2, 2, 2, 10), -1)
  assert.equal(getCellIndex(100, 50, 100, 50, 0, 2, 2, 10), -1)
})

test('history bounds retained cell deltas and render size caps avoid unsafe bitmaps', () => {
  let stack: HistoryEntry[] = []
  for (let index = 0; index < MAX_HISTORY_ENTRIES + 3; index += 1) stack = pushHistory(stack, { label: 'paint', patches: [[index, -1, 0]] })
  assert.equal(stack.length, MAX_HISTORY_ENTRIES)
  assert.equal(patternCellSize(29, 20), 24)
  assert.equal(patternCellSize(58, 40), 16)
  assert.equal(patternCellSize(102, 80), 7)
  const scale = safeRenderScale(20_000, 20_000, 4)
  assert.ok(scale < 1)
  assert.ok(20_000 * scale <= 16_384)
  assert.ok((20_000 * scale) ** 2 <= 100_000_000)
})

