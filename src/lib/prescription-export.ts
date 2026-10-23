import { File, Paths } from 'expo-file-system'
import { ClipOp, ImageFormat, PaintStyle, Skia, TextAlign } from '@shopify/react-native-skia'
import type { SkCanvas, SkData, SkImage, SkParagraph } from '@shopify/react-native-skia'
import type { PrescriptionDraw } from '@/src/types/phase5'
import { resolvePrescriptionVisual, seededRandom, type PrescriptionLayout, type PrescriptionVisualSpec } from '@/src/lib/prescription-visual-spec'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { prescriptionArtworkUid, type PrescriptionArtworkIdentity } from '@/src/lib/prescription-artwork-identity'

export const PRESCRIPTION_EXPORT_WIDTH = 1080
export const PRESCRIPTION_EXPORT_HEIGHT = 1440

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

function roughLine(canvas: SkCanvas, x: number, y: number, length: number, color: string, seed: number, strokeWidth = 9) {
  const random = seededRandom(seed)
  const path = Skia.Path.Make()
  path.moveTo(x, y)
  const segments = 9
  for (let step = 1; step <= segments; step += 1) {
    path.lineTo(x + (length * step) / segments, y + (random() - 0.5) * strokeWidth * 2.2)
  }
  canvas.drawPath(path, paint(color, 0.9, PaintStyle.Stroke, strokeWidth))
  path.dispose()
}

function star(canvas: SkCanvas, x: number, y: number, radius: number, color: string, seed: number) {
  const random = seededRandom(seed)
  const path = Skia.Path.Make()
  for (let point = 0; point < 10; point += 1) {
    const angle = -Math.PI / 2 + point * Math.PI / 5
    const roughRadius = radius * (point % 2 ? 0.46 : 0.94) * (0.94 + random() * 0.12)
    const px = x + Math.cos(angle) * roughRadius
    const py = y + Math.sin(angle) * roughRadius
    if (point === 0) path.moveTo(px, py)
    else path.lineTo(px, py)
  }
  path.close()
  canvas.drawPath(path, paint(color))
  const edge = paint('#2C3035', 0.32, PaintStyle.Stroke, Math.max(2, radius * 0.045))
  canvas.drawPath(path, edge)
  path.dispose()
}

function paperScrap(canvas: SkCanvas, x: number, y: number, width: number, height: number, color: string, seed: number, rotation = 0) {
  const random = seededRandom(seed)
  const path = Skia.Path.Make()
  const points = [
    [x + width * (0.03 + random() * 0.05), y + height * (0.02 + random() * 0.05)],
    [x + width * (0.91 + random() * 0.06), y + height * 0.01],
    [x + width * 0.98, y + height * (0.84 + random() * 0.1)],
    [x + width * (0.69 + random() * 0.1), y + height * 0.98],
    [x + width * 0.05, y + height * (0.92 + random() * 0.06)],
  ]
  canvas.save()
  canvas.rotate(rotation, x + width / 2, y + height / 2)
  points.forEach(([px, py], index) => index === 0 ? path.moveTo(px!, py!) : path.lineTo(px!, py!))
  path.close()
  canvas.drawPath(path, paint(color))
  canvas.drawPath(path, paint('#25272B', 0.13, PaintStyle.Stroke, 4))
  path.dispose()
  canvas.restore()
}

function buildParagraph(text: string, size: number, color: string, align: TextAlign, weight = 500): SkParagraph {
  const builder = Skia.ParagraphBuilder.Make({
    textAlign: align,
    textStyle: {
      color: Skia.Color(color),
      fontFamilies: ['sans-serif'],
      fontSize: size,
      fontStyle: { weight },
      heightMultiplier: 1.38,
      locale: 'zh-CN',
    },
  })
  builder.addText(text)
  const paragraph = builder.build()
  builder.dispose()
  return paragraph
}

function fitParagraph(text: string, sizes: readonly number[], color: string, width: number, height: number, align: TextAlign, weight = 500) {
  for (const size of sizes) {
    const paragraph = buildParagraph(text, size, color, align, weight)
    paragraph.layout(width)
    if (paragraph.getHeight() <= height) return paragraph
    paragraph.dispose()
  }
  return null
}

function drawVinyl(canvas: SkCanvas, spec: PrescriptionVisualSpec) {
  const centerX = spec.vinylX * PRESCRIPTION_EXPORT_WIDTH
  const centerY = spec.vinylY * PRESCRIPTION_EXPORT_HEIGHT
  const radius = spec.layout === 'B' ? 360 : spec.layout === 'E' ? 310 : 255
  circle(canvas, centerX, centerY, radius, '#202226')
  for (let index = 1; index <= 7; index += 1) circle(canvas, centerX, centerY, radius * (0.9 - index * 0.085), '#AEB2B4', 0.2, 2 + index * 0.3)
  circle(canvas, centerX, centerY, radius * 0.27, spec.palette.accent)
  circle(canvas, centerX, centerY, radius * 0.045, '#202226')
}

async function loadAvatarImage(avatarUrl?: string | null): Promise<{ data: SkData; image: SkImage } | null> {
  const url = resolveMediaUrl(avatarUrl)
  if (!url) return null
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)
  try {
    const response = await fetch(url, { credentials: 'omit', signal: controller.signal })
    if (!response.ok) return null
    const buffer = await response.arrayBuffer()
    if (!buffer.byteLength || buffer.byteLength > 5 * 1024 * 1024) return null
    const data = Skia.Data.fromBytes(new Uint8Array(buffer))
    const image = Skia.Image.MakeImageFromEncoded(data)
    if (!image) {
      data.dispose()
      return null
    }
    return { data, image }
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

function drawPrescriptionIdentity(canvas: SkCanvas, spec: PrescriptionVisualSpec, image: SkImage | null, uid?: number | null) {
  const centerX = PRESCRIPTION_EXPORT_WIDTH / 2
  const centerY = 256
  const radius = 54
  if (image) {
    const clip = Skia.Path.Make()
    const sourceSize = Math.min(image.width(), image.height())
    clip.addCircle(centerX, centerY, radius)
    canvas.save()
    canvas.clipPath(clip, ClipOp.Intersect, true)
    canvas.drawImageRect(image, Skia.XYWHRect((image.width() - sourceSize) / 2, (image.height() - sourceSize) / 2, sourceSize, sourceSize), Skia.XYWHRect(centerX - radius, centerY - radius, radius * 2, radius * 2), Skia.Paint())
    canvas.restore()
    clip.dispose()
  } else {
    circle(canvas, centerX, centerY, radius, spec.palette.accent)
    const fallback = buildParagraph('E', 64, spec.palette.paper, TextAlign.Center, 800)
    fallback.layout(radius * 2)
    fallback.paint(canvas, centerX - radius, centerY - radius + 5)
    fallback.dispose()
  }
  circle(canvas, centerX, centerY, radius, spec.palette.paper, 1, 5)
  const identity = buildParagraph(prescriptionArtworkUid(uid), 22, spec.palette.ink, TextAlign.Center, 700)
  identity.layout(360)
  identity.paint(canvas, centerX - 180, 318)
  identity.dispose()
}

function drawLayout(canvas: SkCanvas, spec: PrescriptionVisualSpec) {
  const { palette, layout } = spec
  rect(canvas, 0, 0, 1080, 1440, palette.background)
  if (layout === 'A') {
    rect(canvas, -35, 270, 1150, 118, palette.secondary)
    paperScrap(canvas, 91, 344, 905, 744, palette.paper, spec.seed, spec.paperRotation)
    drawVinyl(canvas, { ...spec, layout: 'A' })
  } else if (layout === 'B') {
    rect(canvas, 0, 0, 1080, 1440, palette.paper)
    drawVinyl(canvas, spec)
    paperScrap(canvas, 65, 300, 910, 778, palette.paper, spec.seed ^ 0x2519, -1.4)
    roughLine(canvas, 72, 1110, 620, palette.secondary, spec.seed ^ 0x91, 26)
  } else if (layout === 'C') {
    rect(canvas, 0, 0, 1080, 1440, palette.background)
    rect(canvas, 0, 1002, 1080, 438, palette.secondary)
    paperScrap(canvas, 66, 290, 948, 790, palette.paper, spec.seed ^ 0x710, spec.paperRotation * 0.5)
    roughLine(canvas, 84, 250, 890, palette.accent, spec.seed ^ 0x83, 32)
  } else if (layout === 'D') {
    rect(canvas, 0, 0, 1080, 724, palette.background)
    rect(canvas, 0, 724, 1080, 716, palette.secondary)
    paperScrap(canvas, 94, 302, 890, 756, palette.paper, spec.seed ^ 0x33, spec.paperRotation)
    rect(canvas, 175, 1108, 420, 24, palette.accent)
  } else if (layout === 'E') {
    rect(canvas, 0, 0, 1080, 1440, '#25282B')
    rect(canvas, 58, 56, 964, 1328, palette.background)
    drawVinyl(canvas, spec)
    paperScrap(canvas, 94, 324, 780, 740, palette.paper, spec.seed ^ 0xE5, -0.8)
    roughLine(canvas, 113, 1160, 520, palette.accent, spec.seed ^ 0x71, 13)
  } else {
    rect(canvas, 0, 0, 1080, 1440, palette.paper)
    rect(canvas, -90, 160, 1270, 210, palette.background)
    paperScrap(canvas, 112, 322, 850, 772, palette.paper, spec.seed ^ 0xF6, spec.paperRotation * 0.8)
    for (let index = 0; index < 7; index += 1) roughLine(canvas, 72, 260 + index * 12, 920, palette.secondary, spec.seed + index * 19, 4 + index % 3)
    drawVinyl(canvas, { ...spec, layout: 'F' })
  }

  spec.starPositions.forEach((position, index) => {
    star(canvas, position.x * 1080, position.y * 1440, 24 + position.scale * 27, index % 2 ? palette.accent : palette.secondary, spec.seed + index * 43)
  })
  const tape = paint(palette.paper, 0.76)
  canvas.save()
  canvas.rotate(spec.paperRotation * 0.8, 545, 309)
  canvas.drawRect(Skia.XYWHRect(450, 286, 190, 46), tape)
  canvas.restore()
  for (let index = 0; index < 24; index += 1) {
    const random = seededRandom(spec.seed + 910 + index)
    circle(canvas, 60 + random() * 960, 250 + random() * 890, 1.2 + random() * 2.6, palette.ink, 0.14)
  }
}

export function prescriptionArtworkSpec(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout) {
  return resolvePrescriptionVisual({
    dateKey: draw.dateKey,
    prescriptionId: draw.id,
    songId: draw.lyric?.id,
    songTitle: draw.lyric?.songTitle,
  }, forcedLayout)
}

export async function exportPrescriptionPng(draw: PrescriptionDraw, forcedLayout?: PrescriptionLayout, identity: PrescriptionArtworkIdentity = {}) {
  const lyric = draw.lyric?.text.trim()
  const songTitle = draw.lyric?.songTitle.trim()
  if (!lyric || !songTitle) throw new Error('这份处方暂无完整的歌曲与正文信息。')
  const avatar = await loadAvatarImage(identity.avatarUrl)
  try {
  const spec = prescriptionArtworkSpec(draw, forcedLayout)
  const { paper, ink, accent } = spec.palette
  const textWidth = 800
  const title = fitParagraph(`《${songTitle}》`, [76, 70, 64, 58, 52, 46, 40, 34], ink, textWidth, 190, TextAlign.Center, 700)
  const body = fitParagraph(`「${lyric}」`, [44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24, 22], ink, textWidth, 516, TextAlign.Center, 500)
  const metaText = `本次获得挂号费 +${draw.points}`
  const meta = fitParagraph(metaText, [32, 30, 28, 26, 24], ink, textWidth, 76, TextAlign.Center, 700)
  if (!title || !body || !meta) {
    title?.dispose()
    body?.dispose()
    meta?.dispose()
    throw new Error('处方文本过长，图片无法完整排版，请稍后重试。')
  }

  const recorder = Skia.PictureRecorder()
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, PRESCRIPTION_EXPORT_WIDTH, PRESCRIPTION_EXPORT_HEIGHT))
  drawLayout(canvas, spec)

  const brand = buildParagraph('ECFC  /  DAILY PRESCRIPTION', 27, paper, TextAlign.Left, 700)
  brand.layout(720)
  brand.paint(canvas, 98, 102)
  const date = buildParagraph(draw.dateKey.replaceAll('-', '.'), 25, paper, TextAlign.Right, 600)
  date.layout(245)
  date.paint(canvas, 735, 102)
  drawPrescriptionIdentity(canvas, spec, avatar?.image ?? null, identity.uid)

  const contentX = 140
  const contentWidth = 800
  const titleY = 380
  const bodyY = 585
  const metaY = 1188
  title.layout(textWidth)
  body.layout(textWidth)
  meta.layout(textWidth)
  title.paint(canvas, contentX, titleY)
  body.paint(canvas, contentX, bodyY + (516 - body.getHeight()) / 2)
  meta.paint(canvas, contentX, metaY)
  roughLine(canvas, contentX + 80, 1135, contentWidth - 160, accent, spec.seed ^ 0xAC, 11)

  const artist = buildParagraph('EASON CHAN  ·  私家E院', 20, paper, TextAlign.Center, 600)
  artist.layout(contentWidth)
  artist.paint(canvas, contentX, 1320)
  const code = draw.prescriptionCode ? `RX  ${draw.prescriptionCode}` : 'RX  DAILY RECORD'
  const number = buildParagraph(code, 15, paper, TextAlign.Center, 500)
  number.layout(contentWidth)
  number.paint(canvas, contentX, 1360)

  const picture = recorder.finishRecordingAsPicture()
  const surface = Skia.Surface.MakeOffscreen(PRESCRIPTION_EXPORT_WIDTH, PRESCRIPTION_EXPORT_HEIGHT)
  ;[title, body, meta, brand, date, artist, number].forEach((paragraph) => paragraph.dispose())
  if (!surface) {
    picture.dispose()
    throw new Error('无法创建处方图片，请稍后重试。')
  }

  let image: ReturnType<typeof surface.makeImageSnapshot> | null = null
  try {
    surface.getCanvas().drawPicture(picture)
    surface.flush()
    image = surface.makeImageSnapshot()
    const bytes = image.encodeToBytes(ImageFormat.PNG)
    if (!bytes?.length) throw new Error('处方图片导出失败，请重试。')
    const file = new File(Paths.cache, `ecfc-prescription-${draw.dateKey}-${Date.now()}.png`)
    file.create({ intermediates: true, overwrite: true })
    file.write(bytes)
    return { uri: file.uri, width: PRESCRIPTION_EXPORT_WIDTH, height: PRESCRIPTION_EXPORT_HEIGHT, spec }
  } finally {
    image?.dispose()
    surface.dispose()
    picture.dispose()
  }
  } finally {
    avatar?.image.dispose()
    avatar?.data.dispose()
  }
}

export const PrescriptionExportRenderer = exportPrescriptionPng
