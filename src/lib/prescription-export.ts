import { File, Paths } from 'expo-file-system'
import { ClipOp, ImageFormat, PaintStyle, Skia, TextAlign } from '@shopify/react-native-skia'
import type { SkCanvas, SkImage, SkParagraph, SkPicture } from '@shopify/react-native-skia'
import type { PrescriptionDraw } from '@/src/types/phase5'
import { PRESCRIPTION_DESIGN_CANVAS, prescriptionIdentityLayout } from '@/src/lib/prescription-design'
import { PRESCRIPTION_ARTWORK_VERSION, resolvePrescriptionVisual, seededRandom, type PrescriptionLayout, type PrescriptionVisualSpec } from '@/src/lib/prescription-visual-spec'
import type { PrescriptionArtworkIdentity } from '@/src/lib/prescription-artwork-identity'
import { prescriptionArtworkForeground } from '@/src/lib/prescription-artwork-model'
import { RefCountedCache } from '@/src/lib/ref-counted-cache'
import { acquirePrescriptionAvatar, type PrescriptionAvatarLease } from '@/src/lib/prescription-avatar'

export const PRESCRIPTION_EXPORT_WIDTH = PRESCRIPTION_DESIGN_CANVAS.width
export const PRESCRIPTION_EXPORT_HEIGHT = PRESCRIPTION_DESIGN_CANVAS.height

type ExportedPrescriptionImage = Readonly<{
  uri: string
  width: number
  height: number
  spec: PrescriptionVisualSpec
  avatarRendered: boolean
}>

export type DailyPrescriptionRenderStage =
  | 'FONT_LOAD_FAILED'
  | 'IMAGE_LOAD_FAILED'
  | 'SURFACE_CREATE_FAILED'
  | 'CANVAS_DRAW_FAILED'
  | 'SNAPSHOT_FAILED'
  | 'ENCODE_FAILED'
  | 'FILE_WRITE_FAILED'
  | 'UNKNOWN_RENDER_FAILURE'

export class DailyPrescriptionRenderError extends Error {
  readonly stage: DailyPrescriptionRenderStage

  constructor(stage: DailyPrescriptionRenderStage, message: string) {
    super(message)
    this.name = 'DailyPrescriptionRenderError'
    this.stage = stage
  }
}

function redactDiagnostic(value: string) {
  return value
    .replace(/https?:\/\/\S+/giu, '[url]')
    .replace(/bearer\s+\S+/giu, 'Bearer [redacted]')
    .replace(/(authorization|cookie|token|secret|password)\s*[:=]\s*\S+/giu, '$1=[redacted]')
    .slice(0, 1200)
}

export function reportDailyPrescriptionRenderFailure(stage: DailyPrescriptionRenderStage, error: unknown) {
  return renderError(stage, error)
}

function renderError(stage: DailyPrescriptionRenderStage, error: unknown, context: { font?: string; asset?: string } = {}) {
  const existing = error instanceof DailyPrescriptionRenderError ? error : null
  const actualStage = existing?.stage || stage
  const original = existing || (error instanceof Error ? error : new Error(String(error)))
  if (__DEV__) {
    console.warn('[DailyRxRenderer]', {
      stage: actualStage,
      error: redactDiagnostic(original.message),
      stack: original.stack ? redactDiagnostic(original.stack) : undefined,
      font: context.font,
      asset: context.asset,
    })
  }
  if (existing) return existing
  return new DailyPrescriptionRenderError(actualStage, redactDiagnostic(original.message) || '处方图片暂时无法生成。')
}

function paint(color: string, alpha = 1, style = PaintStyle.Fill, strokeWidth = 1) {
  const result = Skia.Paint()
  result.setColor(Skia.Color(color))
  result.setAlphaf(alpha)
  result.setStyle(style)
  result.setStrokeWidth(strokeWidth)
  result.setAntiAlias(true)
  return result
}

function rect(canvas: SkCanvas, x: number, y: number, width: number, height: number, color: string, alpha = 1) {
  canvas.drawRect(Skia.XYWHRect(x, y, width, height), paint(color, alpha))
}

function circle(canvas: SkCanvas, x: number, y: number, radius: number, color: string, alpha = 1, stroke = 0) {
  canvas.drawCircle(x, y, radius, paint(color, alpha, stroke ? PaintStyle.Stroke : PaintStyle.Fill, stroke || 1))
}

function buildParagraph(text: string, size: number, color: string, align: TextAlign, weight = 500, maxLines = 1): SkParagraph {
  try {
    const builder = Skia.ParagraphBuilder.Make({
      textAlign: align,
      maxLines,
      ellipsis: '…',
    })
    try {
      builder.pushStyle({
        color: Skia.Color(color),
        fontFamilies: ['sans-serif'],
        fontSize: size,
        fontStyle: { weight },
        heightMultiplier: 1.38,
        locale: 'zh-CN',
      })
      builder.addText(text)
      builder.pop()
      return builder.build()
    } finally {
      // Skia 2.6.2's native ParagraphBuilder has no dispose export (web does).
      // Its native owner is released by JSI GC; never turn a successful build
      // into a FONT_LOAD_FAILED exception in finally.
      if (typeof builder.dispose === 'function') builder.dispose()
    }
  } catch (error) {
    throw renderError('FONT_LOAD_FAILED', error, { font: 'sans-serif' })
  }
}

function fitParagraph(text: string, sizes: readonly number[], color: string, width: number, height: number, align: TextAlign, weight = 500, maxLines = 1) {
  for (const size of sizes) {
    // Measure the complete paragraph first: a maxLines-truncated paragraph can
    // otherwise appear to fit while silently dropping part of the prescription.
    const paragraph = buildParagraph(text, size, color, align, weight, 1000)
    paragraph.layout(width)
    if (paragraph.getHeight() <= height && paragraph.getLineMetrics().length <= maxLines) return paragraph
    paragraph.dispose()
  }
  return null
}

function fitSingleLineParagraph(text: string, sizes: readonly number[], color: string, width: number) {
  let smallest: SkParagraph | null = null
  let smallestWidth = 0
  for (const size of sizes) {
    const paragraph = buildParagraph(text, size, color, TextAlign.Left, 800, 1)
    paragraph.layout(PRESCRIPTION_DESIGN_CANVAS.width * 4)
    const measuredWidth = paragraph.getMaxIntrinsicWidth()
    paragraph.layout(Math.max(1, measuredWidth + 1))
    if (measuredWidth <= width) {
      smallest?.dispose()
      return { paragraph, measuredWidth, horizontalScale: 1 }
    }
    smallest?.dispose()
    smallest = paragraph
    smallestWidth = measuredWidth
  }
  return smallest ? { paragraph: smallest, measuredWidth: smallestWidth, horizontalScale: Math.min(1, width / Math.max(1, smallestWidth)) } : null
}

function drawStar(canvas: SkCanvas, x: number, y: number, radius: number, color: string, seed: number) {
  const random = seededRandom(seed)
  const path = Skia.Path.Make()
  for (let point = 0; point < 10; point += 1) {
    const angle = -Math.PI / 2 + point * Math.PI / 5
    const jitter = 0.94 + random() * 0.12
    const length = radius * (point % 2 ? 0.46 : 0.94) * jitter
    const px = x + Math.cos(angle) * length
    const py = y + Math.sin(angle) * length
    if (point === 0) path.moveTo(px, py)
    else path.lineTo(px, py)
  }
  path.close()
  canvas.drawPath(path, paint(color))
  canvas.drawPath(path, paint('#25272B', 0.22, PaintStyle.Stroke, Math.max(2, radius * 0.045)))
  path.dispose()
}

function drawVinyl(canvas: SkCanvas, spec: PrescriptionVisualSpec) {
  const { width, height, vinyl } = PRESCRIPTION_DESIGN_CANVAS
  for (const record of spec.vinyls) {
    const centerX = record.x * width
    const centerY = record.y * height
    const radius = vinyl.radius * record.radiusScale
    circle(canvas, centerX, centerY, radius, '#202226')
    canvas.save()
    canvas.rotate(record.rotation, centerX, centerY)
    for (let index = 0; index < record.grooveCount; index += 1) {
      circle(canvas, centerX, centerY, radius * (0.9 - index * 0.09), '#AEB2B4', 0.23, 3)
    }
    circle(canvas, centerX, centerY, radius * record.labelRadiusRatio, record.labelColor)
    circle(canvas, centerX, centerY, radius * record.labelRadiusRatio * 0.8, '#FFF3CD', 0.3, 2)
    rect(canvas, centerX - radius * 0.13, centerY - radius * 0.15, radius * 0.26, 4, '#FFF3CD', 0.64)
    circle(canvas, centerX, centerY, radius * 0.035, '#141719')
    canvas.restore()
  }
}

function drawAccentBlocks(canvas: SkCanvas, spec: PrescriptionVisualSpec) {
  for (const block of [...spec.stripes, ...spec.accentBlocks]) {
    canvas.save()
    canvas.rotate(block.rotation, (block.x + block.width / 2) * PRESCRIPTION_DESIGN_CANVAS.width, (block.y + block.height / 2) * PRESCRIPTION_DESIGN_CANVAS.height)
    rect(canvas, block.x * PRESCRIPTION_DESIGN_CANVAS.width, block.y * PRESCRIPTION_DESIGN_CANVAS.height,
      block.width * PRESCRIPTION_DESIGN_CANVAS.width, block.height * PRESCRIPTION_DESIGN_CANVAS.height,
      spec.palette[block.color], 0.94)
    canvas.restore()
  }
}

function drawAvatar(canvas: SkCanvas, image: SkImage, x: number, y: number) {
  const { avatarRadius: radius } = PRESCRIPTION_DESIGN_CANVAS.identity
  const sourceSize = Math.min(image.width(), image.height())
  const clip = Skia.Path.Make()
  try {
    clip.addCircle(x, y, radius)
    canvas.save()
    try {
      canvas.clipPath(clip, ClipOp.Intersect, true)
      canvas.drawImageRect(image,
        Skia.XYWHRect((image.width() - sourceSize) / 2, (image.height() - sourceSize) / 2, sourceSize, sourceSize),
        Skia.XYWHRect(x - radius, y - radius, radius * 2, radius * 2), paint('#FFFFFF'))
    } finally {
      canvas.restore()
    }
  } finally {
    clip.dispose()
  }
  circle(canvas, x, y, radius, '#F4EBD4', 1, 3)
}

function drawParagraph(canvas: SkCanvas, text: string, size: number, color: string, align: TextAlign, x: number, y: number, width: number, weight = 500) {
  const paragraph = buildParagraph(text, size, color, align, weight)
  paragraph.layout(width)
  paragraph.paint(canvas, x, y)
  paragraph.dispose()
}

export function prescriptionArtworkSpec(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout) {
  return resolvePrescriptionVisual({
    dateKey: draw.dateKey,
    prescriptionId: draw.id,
    songId: draw.lyric?.id,
    songTitle: draw.lyric?.songTitle,
    lyricText: draw.lyric?.text,
  }, forcedLayout)
}

function hash(value: string) {
  let result = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index)
    result = Math.imul(result, 16777619)
  }
  return (result >>> 0).toString(36)
}

export function prescriptionArtworkCacheKey(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout, identity: PrescriptionArtworkIdentity = {}) {
  return hash(JSON.stringify([
    PRESCRIPTION_ARTWORK_VERSION,
    draw.dateKey,
    draw.lyric?.id || draw.lyric?.songTitle || '',
    draw.lyric?.songTitle || '',
    draw.lyric?.text || '',
    draw.points,
    forcedLayout || '',
    identity.uid ?? '',
    identity.nickname || '',
    identity.avatarUrl || '',
  ]))
}

const exportCache = new Map<string, Promise<ExportedPrescriptionImage>>()

export function recordPrescriptionArtwork(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout, identity: PrescriptionArtworkIdentity = {}, suppliedSpec?: PrescriptionVisualSpec, avatarImage?: SkImage | null): { picture: SkPicture; spec: PrescriptionVisualSpec } {
  const foreground = prescriptionArtworkForeground(draw, identity)
  if (!foreground.quote || !foreground.title) throw renderError('UNKNOWN_RENDER_FAILURE', new Error('这份处方暂无完整的歌曲与正文信息。'))
  const spec = suppliedSpec || prescriptionArtworkSpec(draw, forcedLayout)
  const geometry = PRESCRIPTION_DESIGN_CANVAS
  const { paper, ink, accent } = spec.palette
  const titleBox = spec.titlePosition
  const quoteBox = spec.quotePosition
  const rewardBox = spec.rewardPosition
  let title: SkParagraph | null = null
  let quote: SkParagraph | null = null
  let reward: SkParagraph | null = null
  let brand: SkParagraph | null = null
  let nickname: SkParagraph | null = null
  let uid: SkParagraph | null = null
  let titleWidth = 0
  let titleScale = 1
  let recorder: ReturnType<typeof Skia.PictureRecorder>
  try { recorder = Skia.PictureRecorder() } catch (error) { throw renderError('UNKNOWN_RENDER_FAILURE', error) }
  let stage: DailyPrescriptionRenderStage = 'FONT_LOAD_FAILED'
  try {
    const fittedTitle = fitSingleLineParagraph(foreground.title, geometry.title.fontSizes, ink, titleBox.width)
    title = fittedTitle?.paragraph || null
    titleWidth = fittedTitle?.measuredWidth || 0
    titleScale = fittedTitle?.horizontalScale || 1
    quote = fitParagraph(foreground.quote, geometry.quote.fontSizes, ink, quoteBox.width, quoteBox.height, TextAlign.Center, 500, geometry.quote.maxLines)
    const rewardText = foreground.reward
    reward = fitParagraph(rewardText, geometry.reward.fontSizes, ink, rewardBox.width, rewardBox.height, TextAlign.Center, 800, geometry.reward.maxLines)
    if (!title || !quote || !reward) throw new Error('处方文本过长，图片无法完整排版。')

    stage = 'CANVAS_DRAW_FAILED'
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, geometry.width, geometry.height))
    rect(canvas, 0, 0, geometry.width, geometry.height, spec.palette.background)
    drawAccentBlocks(canvas, spec)
    drawVinyl(canvas, spec)

    const paperX = spec.paperX
    const paperY = spec.paperY
    canvas.save()
    canvas.translate(paperX, paperY)
    canvas.scale(spec.paperScale, spec.paperScale)
    canvas.rotate(spec.paperRotation, geometry.paper.width / 2, geometry.paper.height / 2)
    canvas.drawRect(Skia.XYWHRect(0, 0, geometry.paper.width, geometry.paper.height), paint(paper))
    canvas.drawRect(Skia.XYWHRect(0, 0, geometry.paper.width, geometry.paper.height), paint(ink, 0.12, PaintStyle.Stroke, 2))

    brand = buildParagraph(foreground.brand, geometry.header.brandFontSize, ink, TextAlign.Left, 800)
    brand.layout(430)
    brand.paint(canvas, 82, 110)
    const identityBox = geometry.identity
    const textMaxWidth = identityBox.width - identityBox.avatarRadius * 2 - identityBox.avatarGap
    let fittedNickname: ReturnType<typeof fitSingleLineParagraph> = null
    if (foreground.nickname) {
      fittedNickname = fitSingleLineParagraph(foreground.nickname, identityBox.nicknameFontSizes, ink, textMaxWidth)
      nickname = fittedNickname?.paragraph || null
    }
    const fittedUid = fitSingleLineParagraph(foreground.uid, identityBox.uidFontSizes, ink, textMaxWidth)
    uid = fittedUid?.paragraph || null
    const identityLayout = prescriptionIdentityLayout(
      fittedNickname ? fittedNickname.measuredWidth * fittedNickname.horizontalScale : 0,
      fittedUid ? fittedUid.measuredWidth * fittedUid.horizontalScale : 0,
    )
    if (avatarImage) drawAvatar(canvas, avatarImage, identityLayout.avatarX, identityLayout.avatarY)

    if (nickname && fittedNickname) {
      canvas.save()
      canvas.translate(identityLayout.nicknameX, identityBox.nicknameY)
      canvas.scale(fittedNickname.horizontalScale, 1)
      nickname.paint(canvas, 0, 0)
      canvas.restore()
    }
    if (uid && fittedUid) {
      canvas.save()
      canvas.translate(identityLayout.uidX, identityBox.uidY)
      canvas.scale(fittedUid.horizontalScale, 1)
      uid.paint(canvas, 0, 0)
      canvas.restore()
    }

    canvas.save()
    const titleX = spec.titleAlignment === 'left' ? titleBox.x : titleBox.x + (titleBox.width - titleWidth * titleScale) / 2
    canvas.translate(titleX, titleBox.y + Math.max(0, (titleBox.height - title.getHeight()) / 2))
    canvas.scale(titleScale, 1)
    title.paint(canvas, 0, 0)
    canvas.restore()
    quote.layout(quoteBox.width)
    quote.paint(canvas, quoteBox.x, quoteBox.y + (quoteBox.height - quote.getHeight()) / 2)
    canvas.save()
    canvas.rotate(spec.decorativeLine.rotation, spec.decorativeLine.x, spec.decorativeLine.y)
    rect(canvas, spec.decorativeLine.x, spec.decorativeLine.y, spec.decorativeLine.width, geometry.rewardRule.height, accent, 0.9)
    canvas.restore()
    reward.layout(rewardBox.width)
    reward.paint(canvas, rewardBox.x, rewardBox.y + (rewardBox.height - reward.getHeight()) / 2)
    drawParagraph(canvas, foreground.date, geometry.date.fontSize, ink, TextAlign.Right, spec.datePosition.x, spec.datePosition.y, spec.datePosition.width, 500)
    spec.starPositions.forEach((position, index) => {
      canvas.save()
      canvas.rotate(position.rotation, position.x, position.y)
      drawStar(canvas, position.x, position.y, 31 * position.scale, index === 0 ? accent : spec.palette.secondary, spec.seed + index * 43)
      canvas.restore()
    })
    canvas.restore()
    return { picture: recorder.finishRecordingAsPicture(), spec }
  } catch (error) {
    const fallbackStage = error instanceof DailyPrescriptionRenderError ? error.stage : stage
    throw renderError(fallbackStage, error, fallbackStage === 'FONT_LOAD_FAILED' ? { font: 'sans-serif' } : {})
  } finally {
    brand?.dispose()
    nickname?.dispose()
    uid?.dispose()
    title?.dispose()
    quote?.dispose()
    reward?.dispose()
  }
}

type CachedPrescriptionArtwork = { picture: SkPicture; spec: PrescriptionVisualSpec; dispose: () => void }
// Skia Canvas commits can replay Picture nodes during navigation/list recycling. Keep an
// evicted native Picture alive briefly so the host renderer can finish its commit.
const prescriptionPictureCache = new RefCountedCache<CachedPrescriptionArtwork>(24, 500)

/** A shared Skia picture lease for the shelf thumbnail and detail route. */
export function acquirePrescriptionArtwork(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout, identity: PrescriptionArtworkIdentity = {}, suppliedSpec?: PrescriptionVisualSpec, avatar?: PrescriptionAvatarLease | null) {
  const key = prescriptionArtworkCacheKey(draw, forcedLayout, identity) + (suppliedSpec ? JSON.stringify(suppliedSpec) : '') + (avatar ? ':avatar' : ':no-avatar')
  let transferred = false
  try {
    const lease = prescriptionPictureCache.acquire(key, () => {
      const artwork = recordPrescriptionArtwork(draw, forcedLayout, identity, suppliedSpec, avatar?.value.image)
      transferred = true
      return { ...artwork, dispose: () => { artwork.picture.dispose(); avatar?.release() } }
    })
    if (!transferred) avatar?.release()
    return lease
  } catch (error) {
    if (!transferred) avatar?.release()
    throw error
  }
}

async function renderPrescriptionPng(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout, identity: PrescriptionArtworkIdentity = {}): Promise<ExportedPrescriptionImage> {
    const geometry = PRESCRIPTION_DESIGN_CANVAS
    const cachedSpec = prescriptionArtworkSpec(draw, forcedLayout)
    const avatar = await acquirePrescriptionAvatar(identity.avatarUrl)
    try {
    const avatarRendered = Boolean(avatar)
    const fileName = 'ecfc-prescription-' + draw.dateKey + '-' + prescriptionArtworkCacheKey(draw, forcedLayout, identity) + (avatarRendered ? '-avatar.png' : '-no-avatar.png')
    const file = new File(Paths.cache, fileName)
    try {
      if (file.exists && file.size > 0) return { uri: file.uri, width: geometry.width, height: geometry.height, spec: cachedSpec, avatarRendered }
    } catch (error) {
      throw renderError('FILE_WRITE_FAILED', error)
    }
    const { picture, spec } = recordPrescriptionArtwork(draw, forcedLayout, identity, cachedSpec, avatar?.value.image)
    let surface: ReturnType<typeof Skia.Surface.Make> | null = null
    if (!surface) {
      try { surface = Skia.Surface.Make(geometry.width, geometry.height) }
      catch (error) { picture.dispose(); throw renderError('SURFACE_CREATE_FAILED', error) }
      if (!surface) { picture.dispose(); throw renderError('SURFACE_CREATE_FAILED', new Error('Skia did not create an export surface.')) }
    }

    let image: ReturnType<typeof surface.makeImageSnapshot> | null = null
    try {
      try {
        surface.getCanvas().drawPicture(picture)
        surface.flush()
      } catch (error) { throw renderError('CANVAS_DRAW_FAILED', error) }
      try { image = surface.makeImageSnapshot() }
      catch (error) { throw renderError('SNAPSHOT_FAILED', error) }
      if (!image) throw renderError('SNAPSHOT_FAILED', new Error('Skia returned an empty export snapshot.'))
      let bytes: Uint8Array
      try { bytes = image.encodeToBytes(ImageFormat.PNG) }
      catch (error) { throw renderError('ENCODE_FAILED', error) }
      if (!bytes?.length) throw renderError('ENCODE_FAILED', new Error('处方图片导出失败，请重试。'))
      let uri: string
      try {
        file.create({ intermediates: true, overwrite: true })
        file.write(bytes)
        uri = file.uri
      } catch (error) { throw renderError('FILE_WRITE_FAILED', error) }
      return { uri, width: geometry.width, height: geometry.height, spec, avatarRendered }
    } finally {
      image?.dispose()
      surface?.dispose()
      picture.dispose()
    }
    } finally {
      avatar?.release()
    }
}

export function exportPrescriptionPng(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout, identity: PrescriptionArtworkIdentity = {}) {
  const key = prescriptionArtworkCacheKey(draw, forcedLayout, identity)
  const existing = exportCache.get(key)
  if (existing) return existing
  const task = renderPrescriptionPng(draw, forcedLayout, identity).then((result) => {
    // A failed avatar request must not permanently cache the fallback export.
    if (identity.avatarUrl && !result.avatarRendered) exportCache.delete(key)
    return result
  }).catch((error: unknown) => {
    exportCache.delete(key)
    throw error
  })
  exportCache.set(key, task)
  if (exportCache.size > 48) {
    const oldestKey = exportCache.keys().next().value
    if (oldestKey && oldestKey !== key) exportCache.delete(oldestKey)
  }
  return task
}

export const PrescriptionExportRenderer = exportPrescriptionPng
