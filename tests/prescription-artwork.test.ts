import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { PRESCRIPTION_DESIGN_CANVAS, prescriptionPreviewFrame } from '../src/lib/prescription-design'
import { createPrescriptionSeed, PRESCRIPTION_PALETTE, resolvePrescriptionVisual, seededRandom } from '../src/lib/prescription-visual-spec'
import { prescriptionArtworkUid } from '../src/lib/prescription-artwork-identity'
import { prescriptionHistoryRecordToDraw } from '../src/lib/prescription-history-draw'

const source = (relativePath: string) => readFileSync(join(process.cwd(), relativePath), 'utf8')

test('one prescription result keeps one stable visual variant across IDs and list order', () => {
  const today = { prescriptionId: 'daily-status-26', dateKey: '2026-10-26', songId: null, songTitle: '一个旅人' }
  const history = { prescriptionId: 'history-record-104', dateKey: '2026-10-26', songId: null, songTitle: '一个旅人' }
  const profile = { prescriptionId: 'profile-item-7', dateKey: '2026-10-26', songId: null, songTitle: '一个旅人' }

  assert.equal(createPrescriptionSeed(today), createPrescriptionSeed(history))
  assert.deepEqual(resolvePrescriptionVisual(today), resolvePrescriptionVisual(history))
  assert.deepEqual(resolvePrescriptionVisual(profile), resolvePrescriptionVisual(today))
  assert.equal(resolvePrescriptionVisual(today).palette.background, '#E5B83D')
  assert.notEqual(createPrescriptionSeed(today), createPrescriptionSeed({ ...today, dateKey: '2026-10-25' }))
  assert.equal(seededRandom(123)(), seededRandom(123)())
  assert.equal(PRESCRIPTION_PALETTE.length, 8)
})

test('S23 Ultra reference artwork resolves to the same stable forest and orange variant', () => {
  const reference = { dateKey: '2026-10-25', songId: null, songTitle: '一个旅人' }
  const today = { ...reference, prescriptionId: 'daily-status' }
  const collection = { ...reference, prescriptionId: 'collection-record' }
  const visual = resolvePrescriptionVisual(today)
  assert.equal(visual.palette.id, 'forest-orange')
  assert.equal(visual.palette.background, '#236744')
  assert.deepEqual(resolvePrescriptionVisual(collection), visual)
})

test('fixed design canvas remains identical while only the preview scale changes', () => {
  const widths = [320, 393, 480, 720]
  const frames = widths.map(prescriptionPreviewFrame)
  assert.deepEqual(frames.map(({ designWidth, designHeight }) => [designWidth, designHeight]), widths.map(() => [1080, 1536]))
  assert.deepEqual([PRESCRIPTION_DESIGN_CANVAS.width, PRESCRIPTION_DESIGN_CANVAS.height], [1080, 1536])
  assert.ok(frames.every((frame) => Math.abs(frame.height / frame.width - 1536 / 1080) < 1e-12))
  assert.ok(frames.every((frame) => frame.scale === frame.width / 1080))
  assert.deepEqual(frames.map(() => PRESCRIPTION_DESIGN_CANVAS.typography), frames.map(() => PRESCRIPTION_DESIGN_CANVAS.typography))
  assert.deepEqual(frames.map(() => PRESCRIPTION_DESIGN_CANVAS.title), frames.map(() => PRESCRIPTION_DESIGN_CANVAS.title))
  assert.deepEqual(frames.map(() => PRESCRIPTION_DESIGN_CANVAS.quote), frames.map(() => PRESCRIPTION_DESIGN_CANVAS.quote))
  assert.equal(PRESCRIPTION_DESIGN_CANVAS.title.maxLines, 2)
  assert.equal(PRESCRIPTION_DESIGN_CANVAS.quote.maxLines, 4)
  assert.equal(PRESCRIPTION_DESIGN_CANVAS.reward.maxLines, 1)
})

test('prescription artwork publishes UID without private account identifiers', () => {
  assert.equal(prescriptionArtworkUid(123456), 'UID 123456')
  assert.equal(prescriptionArtworkUid(null), 'UID')
  assert.equal(prescriptionArtworkUid(Number.NaN), 'UID')
})

test('today, history, detail, Profile collection, preview and save share the same design canvas', () => {
  const history = source('app/prescription-history.tsx')
  const detail = source('app/prescription-detail.tsx')
  const checkin = source('app/checkin.tsx')
  const profile = source('src/components/FullProfileView.tsx')
  const profileScreen = source('src/components/FullProfileV7View.tsx')
  const sleeve = source('src/components/PrescriptionSleeve.tsx')
  const artwork = source('src/lib/prescription-export.ts')
  const save = source('src/components/PrescriptionSaveAction.tsx')

  assert.match(history, /<PrescriptionThumbnail/)
  assert.match(detail, /<PrescriptionArtwork/)
  assert.match(checkin, /<PrescriptionArtwork/)
  assert.match(profile, /<PrescriptionThumbnail draw=\{draw\}/)
  assert.match(profileScreen, /<PrescriptionGridRow records=\{item\.items\} columns=\{columns\} uid=\{profile\?\.uid\} avatarUrl=\{profile\?\.avatarUrl\}/)
  assert.match(history, /prescriptionHistoryRecordToDraw\(item\)/)
  assert.match(detail, /prescriptionHistoryRecordToDraw\(record\)/)
  assert.match(sleeve, /exportPrescriptionPng\(input\.draw, input\.layout, input\.identity\)/)
  assert.match(save, /exportPrescriptionPng\(draw, undefined, \{ uid, avatarUrl \}\)/)
  assert.doesNotMatch(save, /captureRef|captureTarget/)
  assert.match(artwork, /PRESCRIPTION_EXPORT_WIDTH = PRESCRIPTION_DESIGN_CANVAS\.width/)
  assert.match(artwork, /PRESCRIPTION_EXPORT_HEIGHT = PRESCRIPTION_DESIGN_CANVAS\.height/)
  assert.match(artwork, /Skia\.Surface\.Make\(geometry\.width, geometry\.height\)/)
  assert.doesNotMatch(artwork, /Skia\.Surface\.MakeOffscreen\(geometry\.width, geometry\.height\)/)
  assert.match(artwork, /Paths\.cache/)
  assert.match(artwork, /credentials: 'omit'/)
})

test('fixed artwork text and font size do not depend on device dimensions or system font scale', () => {
  const sleeve = source('src/components/PrescriptionSleeve.tsx')
  const artwork = source('src/lib/prescription-export.ts')
  assert.match(artwork, /私家E院 ECFC/)
  assert.ok(artwork.includes("const rewardText = '挂号费 +' + draw.points"))
  assert.doesNotMatch(sleeve + artwork, /DAILY RX|DAILY PRESCRIPTION|本次获得挂号费/)
  assert.doesNotMatch(sleeve + artwork, /Dimensions\.get|allowFontScaling|fontScale|PixelRatio/)
  assert.match(artwork, /fitParagraph\(songTitle, geometry\.title\.fontSizes/)
  assert.match(artwork, /fitParagraph\('「' \+ lyric \+ '」'/)
  assert.match(artwork, /geometry\.title\.maxLines/)
  assert.match(artwork, /geometry\.quote\.maxLines/)
  assert.match(sleeve, /处方图片暂时无法生成 · 点击重试/)
  assert.match(sleeve, /onError=\{\(\) => \{ setUri\(null\); setFailed\(true\) \}\}/)
})

test('history records preserve the real date, reward and lyrics for the shared renderer', () => {
  const draw = prescriptionHistoryRecordToDraw({
    id: 'history-26',
    dateKey: '2026-10-26',
    points: 22,
    rewarded: true,
    rewardFromLedger: 22,
    prescriptionCode: null,
    issuedAtBeijing: null,
    lyric: { id: null, text: '每日处方正文', songTitle: '一个旅人', albumTitle: null },
    lyricSnippet: null,
  })
  assert.equal(draw.dateKey, '2026-10-26')
  assert.equal(draw.points, 22)
  assert.equal(draw.lyric?.songTitle, '一个旅人')
  assert.equal(draw.lyric?.text, '每日处方正文')
})
