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
    capture: async () => { captured = true; return 'file:///cache/visible-card.png' },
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
    capture: async () => 'file:///cache/card.png',
    save: async (uri) => { savedUri = uri },
  })
  assert.equal(savedUri, 'file:///cache/card.png')
  assert.deepEqual(result, { status: 'saved' })
})

test('DAILY_RX_SAVE_ERROR_PATH', async () => {
  const result = await savePrescriptionImage({
    permission: granted,
    requestPermission: async () => granted,
    capture: async () => 'file:///cache/card.png',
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

test('DAILY_RX_CARD_CONTAINS_AVATAR_UID_TITLE_LYRIC_REWARD_AND_BOTTOM_RIGHT_DATE', () => {
  const sleeve = source('src/components/PrescriptionSleeve.tsx')
  assert.match(sleeve, /<Avatar uri=\{avatarUrl\}/)
  assert.match(sleeve, /prescriptionArtworkUid\(uid\)/)
  assert.match(sleeve, /lyric\?\.songTitle/)
  assert.match(sleeve, /lyricText/)
  assert.match(sleeve, /本次获得挂号费 \+\{draw\.points\}/)
  assert.match(sleeve, /right: width \* 0\.075, bottom: height \* 0\.07/)
})

test('DAILY_RX_NO_DUPLICATE_TITLE_OUTSIDE_CARD and DAILY_RX_NO_DUPLICATE_LYRIC_OUTSIDE_CARD', () => {
  const detail = source('app/prescription-detail.tsx')
  const checkin = source('app/checkin.tsx')
  assert.doesNotMatch(detail, /draw\.lyric\.songTitle|draw\.lyric\.text/)
  assert.doesNotMatch(checkin, /prescription\.draw\.lyric\.songTitle|prescription\.draw\.lyric\.text/)
  assert.match(detail, /<PrescriptionSaveAction/)
  assert.match(checkin, /<PrescriptionSaveAction/)
})

test('saving an existing prescription never draws a second prescription or reward', () => {
  const saveAction = source('src/components/PrescriptionSaveAction.tsx')
  assert.doesNotMatch(saveAction, /prescriptionApi\.draw|drawPrescription\(|pointsApi\./)
})
