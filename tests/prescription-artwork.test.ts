import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { findFittingFontSize } from '../src/lib/font-fit'
import { createPrescriptionSeed, PRESCRIPTION_PALETTE, resolvePrescriptionVisual, seededRandom } from '../src/lib/prescription-visual-spec'

const source = (relativePath: string) => readFileSync(join(process.cwd(), relativePath), 'utf8')

test('prescription artwork visual specs remain deterministic across routes', () => {
  const input = { prescriptionId: 'draw-24', dateKey: '2026-09-24', songId: 'song-7', songTitle: 'Shall We Talk' }
  assert.equal(createPrescriptionSeed(input), createPrescriptionSeed(input))
  assert.notEqual(createPrescriptionSeed(input), createPrescriptionSeed({ ...input, dateKey: '2026-09-25' }))
  assert.equal(seededRandom(123)(), seededRandom(123)())
  assert.equal(PRESCRIPTION_PALETTE.length >= 6, true)
  const specs = (['A', 'B', 'C', 'D', 'E', 'F'] as const).map((layout) => resolvePrescriptionVisual(input, layout))
  assert.deepEqual(specs.map((spec) => spec.layout), ['A', 'B', 'C', 'D', 'E', 'F'])
  assert.equal(specs.every((spec) => spec.seed === specs[0]?.seed), true)
  assert.deepEqual(resolvePrescriptionVisual(input), resolvePrescriptionVisual(input))
})

test('prescription artwork typography fitting chooses the largest fitting size', () => {
  const sizes = [56, 48, 40, 32, 24]
  assert.equal(findFittingFontSize(sizes, (size) => size <= 35), 32)
  assert.equal(findFittingFontSize(sizes, () => false), null)
})

test('history and detail routes use the shared artwork renderer and existing history API', () => {
  const history = source('app/prescription-history.tsx')
  const detail = source('app/prescription-detail.tsx')
  const checkin = source('app/checkin.tsx')
  const sleeve = source('src/components/PrescriptionSleeve.tsx')
  const artwork = source('src/lib/prescription-export.ts')
  const save = source('src/components/PrescriptionSaveAction.tsx')
  assert.match(history, /<PrescriptionThumbnail/)
  assert.match(history, /\/prescription-detail/)
  assert.match(detail, /prescriptionApi\.history/)
  assert.match(detail, /<PrescriptionArtwork/)
  assert.match(checkin, /<PrescriptionArtwork/)
  assert.match(checkin, /<PrescriptionSaveAction/)
  assert.match(sleeve, /export function PrescriptionThumbnail/)
  assert.match(sleeve, /export function PrescriptionArtwork/)
  assert.match(artwork, /resolvePrescriptionVisual/)
  assert.match(artwork, /PRESCRIPTION_EXPORT_WIDTH = 1080/)
  assert.match(artwork, /PRESCRIPTION_EXPORT_HEIGHT = 1440/)
  assert.match(save, /Asset\.create\(uri\)/)
  assert.doesNotMatch(sleeve + artwork, /Math\.random\(/)
})

test('artwork gallery is unreachable as a production UI and export uses local files only', () => {
  const gallery = source('app/prescription-artwork-gallery.tsx')
  const artwork = source('src/lib/prescription-export.ts')
  assert.match(gallery, /if \(!__DEV__\) return null/)
  assert.match(artwork, /Paths\.cache/)
  assert.doesNotMatch(artwork, /https?:\/\//)
})