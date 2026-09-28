import { File, Paths } from 'expo-file-system'
import { ImageFormat, PaintStyle, Skia } from '@shopify/react-native-skia'
import type { SkImage } from '@shopify/react-native-skia'
import type { BeadLayerStack, BeadPatternGrid, BeadReferenceLayer } from './types'
import { EMPTY_CELL } from './types'

import { DEFAULT_BEAD_EXPORT_SCALE, patternCellSize, safeRenderScale } from './render-metrics'
export { patternCellSize, safeRenderScale } from './render-metrics'

export function buildPatternPicture(
  pattern: BeadPatternGrid,
  reference?: { image: SkImage | null; layer: BeadReferenceLayer } | null,
  displayGrid = true,
) {
  const cellSize = patternCellSize(pattern.width, pattern.height)
  const width = pattern.width * cellSize
  const height = pattern.height * cellSize
  const recorder = Skia.PictureRecorder()
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height))
  const background = Skia.Paint()
  background.setColor(Skia.Color('#ffffff'))
  canvas.drawRect(Skia.XYWHRect(0, 0, width, height), background)

  if (reference?.image && reference.layer.imageUrl && reference.layer.visible) {
    const image = reference.image
    const contain = Math.min(pattern.width / image.width(), pattern.height / image.height())
    const imageWidth = image.width() * contain * reference.layer.transform.scale
    const imageHeight = image.height() * contain * reference.layer.transform.scale
    const offsetX = pattern.width * reference.layer.transform.x / 100
    const offsetY = pattern.height * reference.layer.transform.y / 100
    const paint = Skia.Paint()
    paint.setAlphaf(reference.layer.opacity / 100)
    canvas.save()
    canvas.translate(pattern.width / 2 + offsetX, pattern.height / 2 + offsetY)
    canvas.rotate(reference.layer.transform.rotation, 0, 0)
    canvas.drawImageRect(
      image,
      Skia.XYWHRect(0, 0, image.width(), image.height()),
      Skia.XYWHRect(-imageWidth / 2, -imageHeight / 2, imageWidth, imageHeight),
      paint,
    )
    canvas.restore()
  }

  const paints = new Map<string, ReturnType<typeof Skia.Paint>>()
  for (let index = 0; index < pattern.cells.length; index += 1) {
    const paletteIndex = pattern.cells[index]
    if (paletteIndex === EMPTY_CELL) continue
    const color = pattern.palette[paletteIndex]?.hex
    if (!color) continue
    let paint = paints.get(color)
    if (!paint) {
      paint = Skia.Paint()
      paint.setColor(Skia.Color(color))
      paints.set(color, paint)
    }
    const x = index % pattern.width
    const y = Math.floor(index / pattern.width)
    canvas.drawRect(Skia.XYWHRect(x * cellSize, y * cellSize, cellSize, cellSize), paint)
  }

  if (displayGrid) {
    const gridPaint = Skia.Paint()
    gridPaint.setStyle(PaintStyle.Stroke)
    gridPaint.setStrokeWidth(0.75)
    for (let x = 0; x <= pattern.width; x += 1) {
      gridPaint.setColor(Skia.Color(x % 5 === 0 ? 'rgba(16,64,99,0.58)' : 'rgba(31,44,58,0.18)'))
      canvas.drawLine(x * cellSize, 0, x * cellSize, height, gridPaint)
    }
    for (let y = 0; y <= pattern.height; y += 1) {
      gridPaint.setColor(Skia.Color(y % 5 === 0 ? 'rgba(16,64,99,0.58)' : 'rgba(31,44,58,0.18)'))
      canvas.drawLine(0, y * cellSize, width, y * cellSize, gridPaint)
    }
  }
  return recorder.finishRecordingAsPicture()
}

export function buildViewportPicture(source: ReturnType<typeof buildPatternPicture>, viewportWidth: number, viewportHeight: number, zoom: number, panX: number, panY: number, patternWidth: number, patternHeight: number) {
  const cellSize = patternCellSize(patternWidth, patternHeight)
  const logicalWidth = patternWidth * cellSize
  const logicalHeight = patternHeight * cellSize
  const scale = Math.min(viewportWidth / logicalWidth, viewportHeight / logicalHeight) * zoom
  const offsetX = (viewportWidth - logicalWidth * scale) / 2 + panX
  const offsetY = (viewportHeight - logicalHeight * scale) / 2 + panY
  const recorder = Skia.PictureRecorder()
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, viewportWidth, viewportHeight))
  canvas.translate(offsetX, offsetY)
  canvas.scale(scale, scale)
  canvas.drawPicture(source)
  return { picture: recorder.finishRecordingAsPicture(), scale, offsetX, offsetY, cellSize }
}

export function exportPatternToPng(pattern: BeadPatternGrid) {
  const cellSize = patternCellSize(pattern.width, pattern.height)
  const logicalWidth = pattern.width * cellSize
  const logicalHeight = pattern.height * cellSize
  const scale = safeRenderScale(logicalWidth, logicalHeight, DEFAULT_BEAD_EXPORT_SCALE)
  const outputWidth = Math.ceil(logicalWidth * scale)
  const outputHeight = Math.ceil(logicalHeight * scale)
  const picture = buildPatternPicture(pattern, null, true)
  const surface = Skia.Surface.MakeOffscreen(outputWidth, outputHeight)
  if (!surface) {
    picture.dispose()
    throw new Error('无法创建作品导出画布')
  }
  let image: SkImage | null = null
  try {
    const canvas = surface.getCanvas()
    canvas.scale(scale, scale)
    canvas.drawPicture(picture)
    surface.flush()
    image = surface.makeImageSnapshot()
    const bytes = image.encodeToBytes(ImageFormat.PNG)
    if (!bytes?.length) throw new Error('PNG 导出失败')
    const file = new File(Paths.cache, 'beethoven-artwork-' + Date.now() + '.png')
    file.create({ intermediates: true, overwrite: true })
    file.write(bytes)
    return { uri: file.uri, width: outputWidth, height: outputHeight }
  } finally {
    image?.dispose()
    surface.dispose()
    picture.dispose()
  }
}

export function exportPatternThumbnailDataUrl(pattern: BeadPatternGrid, maxDimension = 480) {
  const cellSize = patternCellSize(pattern.width, pattern.height)
  const logicalWidth = pattern.width * cellSize
  const logicalHeight = pattern.height * cellSize
  const requestedScale = Math.min(1, maxDimension / Math.max(logicalWidth, logicalHeight))
  const scale = safeRenderScale(logicalWidth, logicalHeight, requestedScale)
  const outputWidth = Math.max(1, Math.ceil(logicalWidth * scale))
  const outputHeight = Math.max(1, Math.ceil(logicalHeight * scale))
  const picture = buildPatternPicture(pattern, null, true)
  const surface = Skia.Surface.MakeOffscreen(outputWidth, outputHeight)
  if (!surface) {
    picture.dispose()
    throw new Error('无法创建作品预览')
  }
  let image: SkImage | null = null
  try {
    const canvas = surface.getCanvas()
    canvas.scale(scale, scale)
    canvas.drawPicture(picture)
    surface.flush()
    image = surface.makeImageSnapshot()
    const encoded = image.encodeToBase64(ImageFormat.PNG)
    if (!encoded) throw new Error('作品预览编码失败')
    return 'data:image/png;base64,' + encoded
  } finally {
    image?.dispose()
    surface.dispose()
    picture.dispose()
  }
}
export function referenceLayerFromStack(stack: BeadLayerStack) {
  return stack.layers.find((layer): layer is BeadReferenceLayer => layer.kind === 'reference-image')
}
