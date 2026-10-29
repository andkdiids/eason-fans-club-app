import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { savePrescriptionImage } from '../src/lib/prescription-save-flow'

const granted = { status: 'granted', canAskAgain: true }
const source = (relativePath: string) => readFileSync(join(process.cwd(), relativePath), 'utf8')

test('DAILY_RX_SAVE_PERMISSION_HANDLED', async () => {
  let captured = false
  let saved = false
  const result = await savePrescriptionImage({
    permission: null,
    requestPermission: async () => ({ status: 'denied', canAskAgain: false }),
    capture: async () => { captured = true; return 'file:///cache/card.png' },
    save: async () => { saved = true },
  })
  assert.deepEqual(result, { status: 'permission-required', canAskAgain: false })
  assert.equal(captured, false)
  assert.equal(saved, false)
})

test('DAILY_RX_CAPTURE_SUCCESS', async () => {
  let captured = false
  const result = await savePrescriptionImage({
    permission: granted,
    requestPermission: async () => granted,
    capture: async () => { captured = true; return 'file:///cache/fixed-canvas.png' },
    save: async () => undefined,
  })
  assert.equal(captured, true)
  assert.deepEqual(result, { status: 'saved' })
})

test('DAILY_RX_SAVE_SUCCESS_PATH', async () => {
  let savedUri = ''
  const result = await savePrescriptionImage({
    permission: granted,
    requestPermission: async () => granted,
    capture: async () => 'file:///cache/fixed-canvas.png',
    save: async (uri) => { savedUri = uri },
  })
  assert.equal(savedUri, 'file:///cache/fixed-canvas.png')
  assert.deepEqual(result, { status: 'saved' })
})

test('DAILY_RX_SAVE_ERROR_PATH', async () => {
  const result = await savePrescriptionImage({
    permission: granted,
    requestPermission: async () => granted,
    capture: async () => 'file:///cache/fixed-canvas.png',
    save: async () => { throw new Error('media library failure') },
  })
  assert.deepEqual(result, { status: 'save-error' })
})

test('capture failures and non-file URIs cannot be reported as saved', async () => {
  const input = {
    permission: granted,
    requestPermission: async () => granted,
    save: async () => undefined,
  }
  assert.deepEqual(await savePrescriptionImage({ ...input, capture: async () => { throw new Error('capture failure') } }), { status: 'capture-error' })
  assert.deepEqual(await savePrescriptionImage({ ...input, capture: async () => 'content://not-a-capture-file' }), { status: 'capture-error' })
})

test('DAILY_RX_ARTWORK_CONTENT_IS_REAL_AND_FIXED', () => {
  const artwork = source('src/lib/prescription-export.ts')
  const artworkModel = source('src/lib/prescription-artwork-model.ts')
  const sleeve = source('src/components/PrescriptionSleeve.tsx')
  assert.match(artworkModel, /brand: '私家E院 ECFC'/)
  assert.equal(artworkModel.includes("reward: '挂号费 +' + draw.points"), true)
  assert.doesNotMatch(sleeve + artwork, /DAILY RX|本次获得挂号费/)
  assert.match(artwork, /if \(avatarImage\) drawAvatar\(canvas, avatarImage, identityLayout\.avatarX, identityLayout\.avatarY\)/)
  assert.match(sleeve, /<Canvas[\s\S]*?<Picture picture=\{picture\}/)
  assert.match(artwork, /PRESCRIPTION_DESIGN_CANVAS/)
})

test('DAILY_RX_SAVE_USES_THE_SAME_RENDERER_AS_PREVIEW', () => {
  const saveAction = source('src/components/PrescriptionSaveAction.tsx')
  const preview = source('src/components/PrescriptionSleeve.tsx')
  const artwork = source('src/lib/prescription-export.ts')
  assert.match(saveAction, /exportPrescriptionPng\(draw, undefined, \{ uid, nickname, avatarUrl \}\)/)
  assert.match(preview, /acquirePrescriptionArtwork\(input\.draw, input\.layout, input\.identity, input\.spec\)/)
  assert.match(artwork, /exportPrescriptionPng[\s\S]*?renderPrescriptionPng\(draw, forcedLayout, identity\)/)
  assert.match(preview, /acquirePrescriptionAvatar\(input\.identity\.avatarUrl\)/)
  assert.match(artwork, /recordPrescriptionArtwork\(draw, forcedLayout, identity, cachedSpec, avatar\?\.value\.image\)/)
  assert.doesNotMatch(saveAction, /captureRef|captureTarget|prescriptionApi\.draw|drawPrescription\(|pointsApi\./)
})

test('collection detail uses the shared 1080x1536 design canvas and a native zoom viewer', () => {
  const detail = source('app/prescription-detail.tsx')
  const viewer = source('src/components/PrescriptionArtworkViewer.tsx')
  const exportSource = source('src/lib/prescription-export.ts')
  assert.match(detail, /PRESCRIPTION_DESIGN_CANVAS/)
  assert.match(detail, /<PrescriptionArtworkViewer[\s\S]*?draw=\{draw\}/)
  assert.match(viewer, /<PrescriptionArtwork draw=\{draw\}/)
  assert.match(viewer, /Gesture\.Pinch\(\)/)
  assert.match(viewer, /numberOfTaps\(2\)/)
  assert.match(viewer, /Gesture\.Pan\(\)/)
  assert.match(viewer, /<Canvas|PrescriptionArtwork/)
  assert.doesNotMatch(detail + viewer, /exportPrescriptionPng|file:\/\/|<Image/)
  assert.match(exportSource, /PRESCRIPTION_EXPORT_WIDTH = PRESCRIPTION_DESIGN_CANVAS\.width/)
  assert.match(exportSource, /PRESCRIPTION_EXPORT_HEIGHT = PRESCRIPTION_DESIGN_CANVAS\.height/)
})
