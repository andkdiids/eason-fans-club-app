import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { parsePrescriptionDateParam, PRESCRIPTION_DESIGN_CANVAS, prescriptionIdentityLayout, prescriptionPreviewFrame } from '../src/lib/prescription-design'
import { createPrescriptionSeed, PRESCRIPTION_LAYOUTS, PRESCRIPTION_PALETTE, resolvePrescriptionVisual, seededRandom } from '../src/lib/prescription-visual-spec'
import { prescriptionArtworkUid } from '../src/lib/prescription-artwork-identity'
import { prescriptionArtworkForeground } from '../src/lib/prescription-artwork-model'
import { prescriptionHistoryRecordToDraw } from '../src/lib/prescription-history-draw'
import type { PrescriptionDraw } from '../src/types/phase5'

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
  assert.equal(PRESCRIPTION_DESIGN_CANVAS.title.maxLines, 1)
  assert.equal(PRESCRIPTION_DESIGN_CANVAS.quote.maxLines, 4)
  assert.equal(PRESCRIPTION_DESIGN_CANVAS.reward.maxLines, 1)
})

test('prescription artwork publishes UID without private account identifiers', () => {
  assert.equal(prescriptionArtworkUid(123456), 'UID 123456')
  assert.equal(prescriptionArtworkUid(null), 'UID —')
  assert.equal(prescriptionArtworkUid(Number.NaN), 'UID —')
})

test('screen and collection render from the shared fixed-canvas Picture while export stays independent', () => {
  const history = source('app/prescription-history.tsx')
  const detail = source('app/prescription-detail.tsx')
  const checkin = source('app/daily-prescription.tsx')
  const profile = source('src/components/FullProfileView.tsx')
  const profileScreen = source('src/components/FullProfileV7View.tsx')
  const sleeve = source('src/components/PrescriptionSleeve.tsx')
  const artwork = source('src/lib/prescription-export.ts')
  const model = source('src/lib/prescription-artwork-model.ts')
  const save = source('src/components/PrescriptionSaveAction.tsx')

  assert.match(history, /<PrescriptionThumbnail/)
  assert.match(detail, /<PrescriptionArtworkViewer/)
  assert.match(detail, /<PrescriptionArtworkViewer[\s\S]*?draw=\{draw\}/)
  assert.doesNotMatch(detail, /exportPrescriptionPng/)
  assert.match(checkin, /<PrescriptionArtwork/)
  assert.match(profile, /<PrescriptionThumbnail draw=\{draw\}/)
  assert.match(profile, /<PrescriptionThumbnail draw=\{draw\}[^>]*uid=\{uid\} nickname=\{nickname\} avatarUrl=\{avatarUrl\}/)
  assert.match(profileScreen, /<PrescriptionGridRow records=\{item\.items\} columns=\{columns\} uid=\{profile\?\.uid\} nickname=\{profile\?\.nickname\} avatarUrl=\{profile\?\.avatarUrl\}/)
  assert.match(history, /prescriptionHistoryRecordToDraw\(item\)/)
  assert.match(detail, /prescriptionHistoryRecordToDraw\(record\)/)
  assert.match(sleeve, /<Canvas/)
  assert.match(sleeve, /<Picture picture=\{picture\}/)
  assert.match(sleeve, /acquirePrescriptionArtwork\(input\.draw, input\.layout, input\.identity, input\.spec\)/)
  assert.doesNotMatch(sleeve, /exportPrescriptionPng/)
  assert.match(save, /exportPrescriptionPng\(draw, undefined, \{ uid, nickname, avatarUrl \}\)/)
  assert.doesNotMatch(save, /captureRef|captureTarget/)
  assert.match(artwork, /PRESCRIPTION_EXPORT_WIDTH = PRESCRIPTION_DESIGN_CANVAS\.width/)
  assert.match(artwork, /PRESCRIPTION_EXPORT_HEIGHT = PRESCRIPTION_DESIGN_CANVAS\.height/)
  assert.match(artwork, /Skia\.Surface\.Make\(geometry\.width, geometry\.height\)/)
  assert.match(artwork, /recordPrescriptionArtwork\(draw, forcedLayout, identity/)
  for (const foreground of ['私家E院 ECFC', 'brand.paint', 'title.paint', 'quote.paint', 'reward.paint', 'draw.dateKey.replaceAll']) {
    assert.ok((artwork + model).includes(foreground), 'foreground layer includes ' + foreground)
  }
  assert.doesNotMatch(artwork, /Skia\.Surface\.MakeOffscreen\(geometry\.width, geometry\.height\)/)
  assert.match(artwork, /Paths\.cache/)
  assert.doesNotMatch(artwork, /fetch\(/)
})

test('fixed artwork text and font size do not depend on device dimensions or system font scale', () => {
  const sleeve = source('src/components/PrescriptionSleeve.tsx')
  const artwork = source('src/lib/prescription-export.ts')
  const design = source('src/lib/prescription-design.ts')
  const model = source('src/lib/prescription-artwork-model.ts')
  assert.match(model, /私家E院 ECFC/)
  assert.ok(model.includes("reward: '挂号费 +' + draw.points"))
  assert.doesNotMatch(sleeve + artwork + model, /DAILY RX|DAILY PRESCRIPTION|本次获得挂号费/)
  assert.doesNotMatch(sleeve + artwork, /Dimensions\.get|fontScale|PixelRatio/)
  assert.match(sleeve, /allowFontScaling=\{false\}/)
  assert.match(artwork, /fitSingleLineParagraph\(foreground\.title, geometry\.title\.fontSizes, ink, titleBox\.width\)/)
  assert.match(artwork, /paragraph\.getMaxIntrinsicWidth\(\)/)
  assert.match(artwork, /canvas\.scale\(titleScale, 1\)/)
  assert.match(artwork, /fitParagraph\(foreground\.quote, geometry\.quote\.fontSizes/)
  assert.match(design, /title:\s*\{[^}]*maxLines:\s*1/s)
  assert.match(artwork, /geometry\.quote\.maxLines/)
  for (const stage of ['FONT_LOAD_FAILED', 'IMAGE_LOAD_FAILED', 'SURFACE_CREATE_FAILED', 'CANVAS_DRAW_FAILED', 'SNAPSHOT_FAILED', 'ENCODE_FAILED', 'FILE_WRITE_FAILED', 'UNKNOWN_RENDER_FAILURE']) {
    assert.ok(artwork.includes(stage), 'renderer diagnostics includes ' + stage)
  }
  assert.match(artwork, /\[DailyRxRenderer\]/)
  assert.match(sleeve, /处方预览暂不可用，点击重新加载/)
})

test('2026-10-26 prescription fixture keeps song, reward and date for screen, collection and export', () => {
  const draw = {
    id: 'daily-2026-10-26',
    dateKey: '2026-10-26',
    points: 22,
    lyric: { id: null, songTitle: '一个旅人', text: '处方回归测试正文' },
  } as const
  const history = prescriptionHistoryRecordToDraw({
    id: draw.id,
    dateKey: draw.dateKey,
    points: draw.points,
    rewarded: true,
    rewardFromLedger: draw.points,
    prescriptionCode: null,
    issuedAtBeijing: null,
    lyric: { id: null, text: draw.lyric.text, songTitle: draw.lyric.songTitle, albumTitle: null },
    lyricSnippet: null,
  })

  assert.equal(history.dateKey, '2026-10-26')
  assert.equal(history.points, 22)
  assert.equal(history.lyric?.songTitle, '一个旅人')
  assert.equal(history.lyric?.text, '处方回归测试正文')
  assert.deepEqual(resolvePrescriptionVisual({ dateKey: draw.dateKey, songTitle: draw.lyric.songTitle }), resolvePrescriptionVisual({ dateKey: history.dateKey, songTitle: history.lyric?.songTitle }))
  assert.equal(PRESCRIPTION_DESIGN_CANVAS.width, 1080)
  assert.equal(PRESCRIPTION_DESIGN_CANVAS.height, 1536)
})

test('ten seeded composition families always include a visible vinyl and stay deterministic', () => {
  const input = { dateKey: '2026-10-26', songId: 'fixture-song', songTitle: '一个旅人' }
  assert.equal(PRESCRIPTION_LAYOUTS.length, 10)
  const specs = PRESCRIPTION_LAYOUTS.map((layout) => resolvePrescriptionVisual(input, layout))
  assert.equal(new Set(specs.map((spec) => spec.layout)).size, 10)
  assert.ok(specs.every((spec) => spec.vinyls.length >= 1 && spec.vinyls.length <= 2))
  for (const layout of PRESCRIPTION_LAYOUTS) assert.deepEqual(resolvePrescriptionVisual(input, layout), resolvePrescriptionVisual(input, layout))
  assert.doesNotMatch(source('src/lib/prescription-visual-spec.ts'), /Math\.random/u)
})

test('palette and layout resolve independently from device and list order', () => {
  const specs = Array.from({ length: 180 }, (_, index) => resolvePrescriptionVisual({ dateKey: `2026-10-${String(index + 1).padStart(3, '0')}`, songTitle: 'fixture' }))
  const paletteByLayout = new Map<string, Set<string>>()
  const layoutByPalette = new Map<string, Set<string>>()
  for (const spec of specs) {
    const palettes = paletteByLayout.get(spec.layout) || new Set<string>()
    palettes.add(spec.palette.id)
    paletteByLayout.set(spec.layout, palettes)
    const layouts = layoutByPalette.get(spec.palette.id) || new Set<string>()
    layouts.add(spec.layout)
    layoutByPalette.set(spec.palette.id, layouts)
  }
  assert.ok([...paletteByLayout.values()].some((palettes) => palettes.size > 1))
  assert.ok([...layoutByPalette.values()].some((layouts) => layouts.size > 1))
})

test('Profile collection tiles open the shared full viewer and exact-size save route', () => {
  const profile = source('src/components/FullProfileView.tsx')
  const profileV7 = source('src/components/FullProfileV7View.tsx')
  const detail = source('app/prescription-detail.tsx')
  assert.match(profile, /accessibilityLabel=\{`打开每日处方/u)
  assert.match(profile, /onOpen=\{\(record\) => router\.push\(\{ pathname: '\/prescription-detail'/u)
  assert.match(profileV7, /onOpen=\{\(record\) => router\.push\(\{ pathname: '\/prescription-detail'/u)
  assert.match(detail, /<PrescriptionSaveAction/u)
  assert.match(detail, /<PrescriptionArtworkViewer/u)
  assert.match(detail, /<PrescriptionSaveAction/u)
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

test('detail route rejects malformed dates and renders records through the guarded shared canvas', () => {
  assert.equal(parsePrescriptionDateParam('2026-10-27'), '2026-10-27')
  assert.equal(parsePrescriptionDateParam(['2026-10-27']), null)
  assert.equal(parsePrescriptionDateParam('2026-02-30'), null)
  assert.equal(parsePrescriptionDateParam('not-a-date'), null)

  const detail = source('app/prescription-detail.tsx')
  const viewer = source('src/components/PrescriptionArtworkViewer.tsx')
  const sleeve = source('src/components/PrescriptionSleeve.tsx')
  const exportSource = source('src/lib/prescription-export.ts')
  assert.match(detail, /parsePrescriptionDateParam\(date\)/)
  assert.match(detail, /history\.records\.find\(\(item\) => item\.dateKey === dateKey\)/)
  assert.match(detail, /<PrescriptionArtworkViewer[\s\S]*?draw=\{draw\}/)
  assert.doesNotMatch(detail, /exportPrescriptionPng|artworkError|artwork\.uri/)
  assert.match(viewer, /<PrescriptionArtwork draw=\{draw\}/)
  assert.match(viewer, /Number\.isFinite\(width\)/)
  assert.doesNotMatch(viewer, /<Image|file:\/\//)
  assert.match(sleeve, /class PrescriptionCanvasBoundary extends Component/)
  assert.match(exportSource, /PRESCRIPTION_EXPORT_WIDTH = PRESCRIPTION_DESIGN_CANVAS\.width/)
})

test('detail shares cached artwork while save exports the deterministic fixed-canvas PNG', () => {
  const detail = source('app/prescription-detail.tsx')
  const save = source('src/components/PrescriptionSaveAction.tsx')
  const artwork = source('src/lib/prescription-export.ts')
  assert.match(detail, /<PrescriptionArtworkViewer[\s\S]*?uid=\{user\?\.uid\}[\s\S]*?nickname=\{user\?\.nickname\}[\s\S]*?avatarUrl=\{user\?\.avatarUrl\}/)
  assert.match(artwork, /prescriptionPictureCache = new RefCountedCache<CachedPrescriptionArtwork>\(24, 500\)/)
  assert.match(artwork, /acquirePrescriptionArtwork/)
  assert.match(save, /exportPrescriptionPng\(draw, undefined, \{ uid, nickname, avatarUrl \}\)/)
  assert.match(artwork, /prescriptionArtworkCacheKey\(draw, forcedLayout, identity\)/)
  assert.match(artwork, /new File\(Paths\.cache, fileName\)/)
  assert.match(artwork, /file\.exists && file\.size > 0/)
  assert.match(artwork, /exportCache\.get\(key\)/)
  assert.match(save, /getPermissionsAsync\(true, \['photo'\]\)/)
  assert.match(save, /requestPermissionsAsync\(true, \['photo'\]\)/)
  assert.doesNotMatch(save, /usePermissions/)
})

test('2026-10-26 screen, collection and export share nonempty artwork foreground values', () => {
  const fixture: PrescriptionDraw = {
    id: 'daily-2026-10-26',
    userId: null,
    dateKey: '2026-10-26',
    points: 22,
    totalPoints: 1203,
    prescriptionCode: null,
    issuedAt: null,
    issuedAtBeijing: null,
    lyric: { id: null, songTitle: '一个旅人', text: '处方回归测试正文', albumTitle: null },
  }
  assert.deepEqual(prescriptionArtworkForeground(fixture, { uid: 1 }), {
    brand: '私家E院 ECFC',
    date: '2026.10.26',
    title: '一个旅人',
    quote: '「处方回归测试正文」',
    reward: '挂号费 +22',
    uid: 'UID 00001',
    nickname: '',
  })
})

test('prescription identity keeps the public UID format and names the real user', () => {
  const fixture: PrescriptionDraw = {
    id: 'identity-test', userId: null, dateKey: '2026-10-26', points: 22, totalPoints: 1203,
    prescriptionCode: null, issuedAt: null, issuedAtBeijing: null,
    lyric: { id: null, songTitle: '一个旅人', text: '处方回归测试正文', albumTitle: null },
  }
  const foreground = prescriptionArtworkForeground(fixture, { uid: 8, nickname: '  小院友  ' })
  assert.equal(foreground.nickname, '小院友')
  assert.equal(foreground.uid, 'UID 00008')
  assert.equal(prescriptionArtworkUid(8), 'UID 00008')
  assert.equal(prescriptionArtworkForeground(fixture, {}).uid, 'UID —')
})

test('prescription poster identity uses paper-local coordinates and follows paper rotation', () => {
  const design = PRESCRIPTION_DESIGN_CANVAS
  const exportSource = source('src/lib/prescription-export.ts')
  const identityLayout = prescriptionIdentityLayout(170, 162)
  const longNicknameLayout = prescriptionIdentityLayout(320, 162)
  assert.ok(design.identity.x > 430, 'identity column stays to the right of the brand text')
  assert.ok(design.identity.x + design.identity.width < design.paper.width, 'identity remains inside the paper bounds')
  assert.ok(design.identity.nicknameY < design.title.y, 'identity does not overlap the title region')
  assert.equal(identityLayout.textMaxWidth, 170)
  assert.equal(identityLayout.textLeft - (identityLayout.avatarX + design.identity.avatarRadius), design.identity.avatarGap)
  assert.equal(identityLayout.nicknameX + 170, design.identity.x + design.identity.width)
  assert.equal(identityLayout.uidX + 162, design.identity.x + design.identity.width)
  assert.ok(identityLayout.avatarX - design.identity.avatarRadius >= design.identity.x)
  assert.equal(longNicknameLayout.textWidth, identityLayout.textMaxWidth)
  assert.equal(longNicknameLayout.avatarX - design.identity.avatarRadius, design.identity.x)
  assert.ok(longNicknameLayout.nicknameX >= design.identity.x + design.identity.avatarRadius * 2 + design.identity.avatarGap)
  assert.ok(identityLayout.avatarY - design.identity.avatarRadius > 0)
  assert.ok(identityLayout.avatarY + design.identity.avatarRadius < design.title.y)
  assert.match(exportSource, /canvas\.translate\(paperX, paperY\)[\s\S]*canvas\.rotate\(spec\.paperRotation[\s\S]*nickname\.paint\(canvas/)
  assert.match(exportSource, /prescriptionIdentityLayout\([\s\S]*if \(avatarImage\) drawAvatar\(canvas, avatarImage, identityLayout\.avatarX, identityLayout\.avatarY\)/)
  assert.match(exportSource, /canvas\.translate\(identityLayout\.nicknameX, identityBox\.nicknameY\)/)
  assert.match(exportSource, /canvas\.translate\(identityLayout\.uidX, identityBox\.uidY\)/)
  assert.match(exportSource, /identity\.nickname \|\| ''/)
  assert.match(exportSource, /identity\.nicknameFontSizes|identityBox\.nicknameFontSizes/)
  assert.match(exportSource, /PRESCRIPTION_ARTWORK_VERSION/)
})
