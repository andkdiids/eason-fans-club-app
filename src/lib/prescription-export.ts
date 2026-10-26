import { File, Paths } from 'expo-file-system'
import { ClipOp, ImageFormat, PaintStyle, Skia, TextAlign } from '@shopify/react-native-skia'
import type { SkCanvas, SkData, SkImage, SkParagraph, SkPicture } from '@shopify/react-native-skia'
import type { PrescriptionDraw } from '@/src/types/phase5'
import { PRESCRIPTION_DESIGN_CANVAS } from '@/src/lib/prescription-design'
import { resolvePrescriptionVisual, seededRandom, type PrescriptionLayout, type PrescriptionVisualSpec } from '@/src/lib/prescription-visual-spec'
import { resolveMediaUrl } from '@/src/lib/media-url'
import type { PrescriptionArtworkIdentity } from '@/src/lib/prescription-artwork-identity'
import { prescriptionArtworkForeground } from '@/src/lib/prescription-artwork-model'

export const PRESCRIPTION_EXPORT_WIDTH = PRESCRIPTION_DESIGN_CANVAS.width
export const PRESCRIPTION_EXPORT_HEIGHT = PRESCRIPTION_DESIGN_CANVAS.height

type ExportedPrescriptionImage = Readonly<{
  uri: string
  width: number
  height: number
  spec: PrescriptionVisualSpec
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
      textStyle: {
        color: Skia.Color(color),
        fontFamilies: ['sans-serif'],
        fontSize: size,
        fontStyle: { weight },
        heightMultiplier: 1.38,
        locale: 'zh-CN',
      },
    })
    try {
      builder.addText(text)
      return builder.build()
    } finally {
      builder.dispose()
    }
  } catch (error) {
    throw renderError('FONT_LOAD_FAILED', error, { font: 'sans-serif' })
  }
}

function fitParagraph(text: string, sizes: readonly number[], color: string, width: number, height: number, align: TextAlign, weight = 500, maxLines = 1) {
  for (const size of sizes) {
    const paragraph = buildParagraph(text, size, color, align, weight, maxLines)
    paragraph.layout(width)
    if (paragraph.getHeight() <= height) return paragraph
    paragraph.dispose()
  }
  return null
}

function fitSingleLineParagraph(text: string, sizes: readonly number[], color: string, width: number) {
  let smallest: SkParagraph | null = null
  let smallestWidth = 0
  for (const size of sizes) {
    const paragraph = buildParagraph(text, size, color, TextAlign.Center, 800, 1)
    paragraph.layout(PRESCRIPTION_DESIGN_CANVAS.width * 4)
    const measuredWidth = paragraph.getMaxIntrinsicWidth()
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
    for (let index = 1; index <= 8; index += 1) {
      circle(canvas, centerX, centerY, radius * (0.96 - index * 0.095), '#AEB2B4', 0.18, 3 + index * 0.4)
    }
    circle(canvas, centerX, centerY, radius * 0.27, spec.palette.accent)
    circle(canvas, centerX, centerY, radius * 0.045, '#202226')
  }
}

function drawAccentBlocks(canvas: SkCanvas, spec: PrescriptionVisualSpec) {
  for (const block of spec.accentBlocks) {
    rect(canvas, block.x * PRESCRIPTION_DESIGN_CANVAS.width, block.y * PRESCRIPTION_DESIGN_CANVAS.height,
      block.width * PRESCRIPTION_DESIGN_CANVAS.width, block.height * PRESCRIPTION_DESIGN_CANVAS.height,
      spec.palette[block.color], 0.94)
  }
}

async function loadAvatarImage(avatarUrl?: string | null): Promise<{ data: SkData; image: SkImage } | null> {
  const url = resolveMediaUrl(avatarUrl)
  if (!url) return null
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)
  try {
    const response = await fetch(url, { credentials: 'omit', signal: controller.signal })
    if (!response.ok) {
      renderError('IMAGE_LOAD_FAILED', new Error('Avatar response ' + response.status), { asset: 'avatar' })
      return null
    }
    const buffer = await response.arrayBuffer()
    if (!buffer.byteLength || buffer.byteLength > 5 * 1024 * 1024) return null
    const data = Skia.Data.fromBytes(new Uint8Array(buffer))
    const image = Skia.Image.MakeImageFromEncoded(data)
    if (!image) {
      data.dispose()
      renderError('IMAGE_LOAD_FAILED', new Error('Avatar image decoding returned no image.'), { asset: 'avatar' })
      return null
    }
    return { data, image }
  } catch (error) {
    renderError('IMAGE_LOAD_FAILED', error, { asset: 'avatar' })
    return null
  } finally {
    clearTimeout(timeout)
  }
}

function drawAvatar(canvas: SkCanvas, image: SkImage | null, x: number, y: number, radius: number, fallback: string) {
  if (image) {
    const clip = Skia.Path.Make()
    const sourceSize = Math.min(image.width(), image.height())
    clip.addCircle(x, y, radius)
    canvas.save()
    canvas.clipPath(clip, ClipOp.Intersect, true)
    canvas.drawImageRect(
      image,
      Skia.XYWHRect((image.width() - sourceSize) / 2, (image.height() - sourceSize) / 2, sourceSize, sourceSize),
      Skia.XYWHRect(x - radius, y - radius, radius * 2, radius * 2),
      paint('#FFFFFF'),
    )
    canvas.restore()
    clip.dispose()
  } else {
    circle(canvas, x, y, radius, fallback)
    const initial = buildParagraph('E', 58, '#FFFFFF', TextAlign.Center, 800)
    initial.layout(radius * 2)
    initial.paint(canvas, x - radius, y - radius + 5)
    initial.dispose()
  }
  circle(canvas, x, y, radius, '#F4EBD4', 1, 4)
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
    draw.dateKey,
    draw.lyric?.id || draw.lyric?.songTitle || '',
    draw.lyric?.songTitle || '',
    draw.lyric?.text || '',
    draw.points,
    forcedLayout || '',
    identity.uid ?? '',
    identity.avatarUrl || '',
  ]))
}

const exportCache = new Map<string, Promise<ExportedPrescriptionImage>>()

export function recordPrescriptionArtwork(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout, identity: PrescriptionArtworkIdentity = {}, avatarImage: SkImage | null = null): { picture: SkPicture; spec: PrescriptionVisualSpec } {
  const foreground = prescriptionArtworkForeground(draw, identity)
  if (!foreground.quote || !foreground.title) throw renderError('UNKNOWN_RENDER_FAILURE', new Error('这份处方暂无完整的歌曲与正文信息。'))
  const spec = prescriptionArtworkSpec(draw, forcedLayout)
  const geometry = PRESCRIPTION_DESIGN_CANVAS
  const { paper, ink, accent } = spec.palette
  let title: SkParagraph | null = null
  let quote: SkParagraph | null = null
  let reward: SkParagraph | null = null
  let brand: SkParagraph | null = null
  let titleWidth = 0
  let titleScale = 1
  let recorder: ReturnType<typeof Skia.PictureRecorder>
  try { recorder = Skia.PictureRecorder() } catch (error) { throw renderError('UNKNOWN_RENDER_FAILURE', error) }
  let stage: DailyPrescriptionRenderStage = 'FONT_LOAD_FAILED'
  try {
    const fittedTitle = fitSingleLineParagraph(foreground.title, geometry.title.fontSizes, ink, geometry.title.width)
    title = fittedTitle?.paragraph || null
    titleWidth = fittedTitle?.measuredWidth || 0
    titleScale = fittedTitle?.horizontalScale || 1
    quote = fitParagraph(foreground.quote, geometry.quote.fontSizes, ink, geometry.quote.width, geometry.quote.height, TextAlign.Center, 500, geometry.quote.maxLines)
    const rewardText = foreground.reward
    reward = fitParagraph(rewardText, geometry.reward.fontSizes, ink, geometry.reward.width, geometry.reward.height, TextAlign.Center, 800, geometry.reward.maxLines)
    if (!title || !quote || !reward) throw new Error('处方文本过长，图片无法完整排版。')

    stage = 'CANVAS_DRAW_FAILED'
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, geometry.width, geometry.height))
    rect(canvas, 0, 0, geometry.width, geometry.height, spec.palette.background)
    drawAccentBlocks(canvas, spec)
    drawVinyl(canvas, spec)

    const paperX = spec.paperX
    const paperY = spec.paperY
    const paperCenterX = paperX + geometry.paper.width / 2
    const paperCenterY = paperY + geometry.paper.height / 2
    canvas.save()
    canvas.rotate(spec.paperRotation * 0.16, paperCenterX, paperCenterY)
    canvas.drawRect(Skia.XYWHRect(paperX, paperY, geometry.paper.width, geometry.paper.height), paint(paper))
    canvas.drawRect(Skia.XYWHRect(paperX, paperY, geometry.paper.width, geometry.paper.height), paint(ink, 0.12, PaintStyle.Stroke, 2))

    brand = buildParagraph(foreground.brand, geometry.header.brandFontSize, ink, TextAlign.Left, 800)
    brand.layout(430)
    brand.paint(canvas, geometry.header.brandX, geometry.header.brandY)
    drawAvatar(canvas, avatarImage, geometry.header.avatarX, geometry.header.avatarY, geometry.header.avatarRadius, accent)
    drawParagraph(canvas, foreground.uid, geometry.header.uidFontSize, ink, TextAlign.Left, geometry.header.uidX, geometry.header.uidY, geometry.header.uidWidth, 700)

    canvas.save()
    canvas.translate(geometry.title.x + geometry.title.width / 2, geometry.title.y + (geometry.title.height - title.getHeight()) / 2)
    canvas.scale(titleScale, 1)
    title.paint(canvas, -titleWidth / 2, 0)
    canvas.restore()
    quote.layout(geometry.quote.width)
    quote.paint(canvas, geometry.quote.x, geometry.quote.y + (geometry.quote.height - quote.getHeight()) / 2)
    rect(canvas, geometry.rewardRule.x, geometry.rewardRule.y, geometry.rewardRule.width, geometry.rewardRule.height, accent, 0.76)
    reward.layout(geometry.reward.width)
    reward.paint(canvas, geometry.reward.x, geometry.reward.y + (geometry.reward.height - reward.getHeight()) / 2)
    drawParagraph(canvas, foreground.date, geometry.date.fontSize, ink, TextAlign.Right, geometry.date.x, geometry.date.y, geometry.date.width, 500)
    spec.starPositions.forEach((position, index) => drawStar(canvas, position.x, position.y, 31 * position.scale, index === 0 ? accent : spec.palette.secondary, spec.seed + index * 43))
    canvas.restore()
    return { picture: recorder.finishRecordingAsPicture(), spec }
  } catch (error) {
    const fallbackStage = error instanceof DailyPrescriptionRenderError ? error.stage : stage
    throw renderError(fallbackStage, error, fallbackStage === 'FONT_LOAD_FAILED' ? { font: 'sans-serif' } : {})
  } finally {
    brand?.dispose()
    title?.dispose()
    quote?.dispose()
    reward?.dispose()
  }
}

async function renderPrescriptionPng(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout, identity: PrescriptionArtworkIdentity = {}): Promise<ExportedPrescriptionImage> {
  const avatar = await loadAvatarImage(identity.avatarUrl)
  try {
    const { picture, spec } = recordPrescriptionArtwork(draw, forcedLayout, identity, avatar?.image ?? null)
    const geometry = PRESCRIPTION_DESIGN_CANVAS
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
      const fileName = 'ecfc-prescription-' + draw.dateKey + '-' + prescriptionArtworkCacheKey(draw, forcedLayout, identity) + '.png'
      let uri: string
      try {
        const file = new File(Paths.cache, fileName)
        file.create({ intermediates: true, overwrite: true })
        file.write(bytes)
        uri = file.uri
      } catch (error) { throw renderError('FILE_WRITE_FAILED', error) }
      return { uri, width: geometry.width, height: geometry.height, spec }
    } finally {
      image?.dispose()
      surface?.dispose()
      picture.dispose()
    }
  } finally {
    avatar?.image.dispose()
    avatar?.data.dispose()
  }
}

export function exportPrescriptionPng(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout, identity: PrescriptionArtworkIdentity = {}) {
  const key = prescriptionArtworkCacheKey(draw, forcedLayout, identity)
  const existing = exportCache.get(key)
  if (existing) return existing
  const task = renderPrescriptionPng(draw, forcedLayout, identity).catch((error: unknown) => {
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
