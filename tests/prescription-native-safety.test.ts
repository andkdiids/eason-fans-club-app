import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = (path: string) => readFileSync(resolve(path), 'utf8')

test('history detail opens from a lightweight date route and reuses the Skia design canvas', () => {
  const history = source('app/prescription-history.tsx')
  const detail = source('app/prescription-detail.tsx')
  const viewer = source('src/components/PrescriptionArtworkViewer.tsx')
  const sleeve = source('src/components/PrescriptionSleeve.tsx')

  assert.match(history, /params: \{ date: item\.dateKey \}/)
  assert.doesNotMatch(history, /JSON\.stringify|base64|imageUri/)
  assert.match(detail, /<PrescriptionArtworkViewer[\s\S]*?draw=\{draw\}/)
  assert.doesNotMatch(detail, /exportPrescriptionPng|new File\(|setArtworkUri/)
  assert.match(viewer, /<PrescriptionArtwork draw=\{draw\}/)
  assert.doesNotMatch(viewer, /<Image\b|uri\.startsWith\('file:/)
  assert.match(sleeve, /acquirePrescriptionArtwork/)
  assert.match(sleeve, /lease\?\.release\(\)/)
  assert.doesNotMatch(sleeve, /picture\?\.dispose\(\)/)
})

test('high-resolution PNG export stays available as a separate explicit save path', () => {
  const save = source('src/components/PrescriptionSaveAction.tsx')
  const exporter = source('src/lib/prescription-export.ts')
  assert.match(save, /exportPrescriptionPng/)
  assert.match(exporter, /PRESCRIPTION_EXPORT_WIDTH/)
  assert.match(exporter, /PRESCRIPTION_EXPORT_HEIGHT/)
  assert.match(exporter, /Skia\.Surface\.Make/)
})
