import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { findFittingFontSize } from '../src/lib/font-fit'
import { createPrescriptionSeed, PRESCRIPTION_PALETTE, resolvePrescriptionVisual, seededRandom } from '../src/lib/prescription-visual-spec'
import { prescriptionArtworkUid } from '../src/lib/prescription-artwork-identity'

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

test('prescription artwork exposes the public UID without relying on private account identifiers', () => {
  assert.equal(prescriptionArtworkUid(123456), 'UID 123456')
  assert.equal(prescriptionArtworkUid(null), 'UID')
  assert.equal(prescriptionArtworkUid(Number.NaN), 'UID')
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
  assert.match(checkin, /uid=\{user\?\.uid\} avatarUrl=\{user\?\.avatarUrl\}/)
  assert.match(history, /uid=\{user\?\.uid\} avatarUrl=\{user\?\.avatarUrl\}/)
  assert.match(detail, /uid=\{user\?\.uid\} avatarUrl=\{user\?\.avatarUrl\}/)
  assert.match(sleeve, /export function PrescriptionThumbnail/)
  assert.match(sleeve, /export function PrescriptionArtwork/)
  assert.match(sleeve, /draw\.lyric\?\.text/)
  assert.match(sleeve, /本次获得挂号费 \+\{draw\.points\}/)
  assert.match(sleeve, /prescriptionArtworkUid\(uid\)/)
  assert.match(sleeve, /<Avatar uri=\{avatarUrl\}/)
  assert.match(artwork, /resolvePrescriptionVisual/)
  assert.match(artwork, /本次获得挂号费 \+\$\{draw\.points\}/)
  assert.match(artwork, /drawPrescriptionIdentity\(canvas, spec, avatar\?\.image \?\? null, identity\.uid\)/)
  assert.match(artwork, /PRESCRIPTION_EXPORT_WIDTH = 1080/)
  assert.match(artwork, /PRESCRIPTION_EXPORT_HEIGHT = 1440/)
  assert.match(save, /Asset\.create\(fileUri\)/)
  assert.match(save, /exportPrescriptionPng\(draw, undefined, \{ uid, avatarUrl \}\)/)
  assert.match(save, /captureRef\(target/)
  assert.match(detail, /captureTarget=\{artworkCaptureRef\}/)
  assert.match(checkin, /captureTarget=\{prescriptionArtworkRef\}/)
  assert.doesNotMatch(save, /prescriptionApi\.draw|drawPrescription\(/)
  assert.doesNotMatch(save, /pointsApi\./)
  assert.doesNotMatch(detail, /draw\.lyric\.songTitle|draw\.lyric\.text/)
  assert.doesNotMatch(checkin, /prescription\.draw\.lyric\.songTitle|prescription\.draw\.lyric\.text/)
  assert.match(sleeve, /onImageReady=\{onAvatarReady\}/)
  assert.match(sleeve, /right: width \* 0\.075, bottom: height \* 0\.07/)
  assert.match(sleeve, /top: height \* 0\.42, height: height \* 0\.21/)
  assert.match(sleeve, /width \* 0\.052/)
  assert.doesNotMatch(sleeve + artwork, /Math\.random\(/)
})

test('artwork gallery is unreachable in production and the saved PNG is generated locally with an optional read-only avatar fetch', () => {
  const gallery = source('app/prescription-artwork-gallery.tsx')
  const artwork = source('src/lib/prescription-export.ts')
  assert.match(gallery, /if \(!__DEV__\) return null/)
  assert.match(artwork, /Paths\.cache/)
  assert.match(artwork, /credentials: 'omit'/)
  assert.match(artwork, /resolveMediaUrl\(avatarUrl\)/)
  assert.doesNotMatch(artwork, /prescriptionApi|upload|COS|DATABASE/)
})
