import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import type { SkImage } from '@shopify/react-native-skia'
import type { BeadPaletteColor, BeadPatternGrid, BeadRgb, BeadSettings } from './types'
import { adjustedRgb, cropRectangle, generatePatternFromPixels } from './generation'

const MAX_SOURCE_SAMPLE_DIMENSION = 1200

/** Native replacement for browser Canvas readback; color conversion remains the Web algorithm. */
export async function generatePatternFromNativeImage(
  uri: string,
  sourceWidth: number,
  sourceHeight: number,
  settings: BeadSettings,
  palette: readonly BeadPaletteColor[],
): Promise<BeadPatternGrid> {
  const width = Math.max(1, Math.min(102, Math.round(settings.width)))
  const height = Math.max(1, Math.min(102, Math.round(settings.height)))
  if (!sourceWidth || !sourceHeight) throw new Error('无法读取图片尺寸')
  const reduction = Math.min(1, MAX_SOURCE_SAMPLE_DIMENSION / Math.max(sourceWidth, sourceHeight))
  const context = ImageManipulator.manipulate(uri)
  let rendered: Awaited<ReturnType<typeof context.renderAsync>> | null = null
  let sourceImage: SkImage | null = null
  let encoded: ReturnType<typeof Skia.Data.fromBase64> | null = null
  let surface: ReturnType<typeof Skia.Surface.MakeOffscreen> | null = null
  let outputImage: SkImage | null = null
  try {
    if (reduction < 1) context.resize({ width: Math.max(1, Math.round(sourceWidth * reduction)), height: Math.max(1, Math.round(sourceHeight * reduction)) })
    rendered = await context.renderAsync()
    const result = await rendered.saveAsync({ format: SaveFormat.PNG, base64: true })
    if (!result.base64) throw new Error('图片采样失败，请重试')
    encoded = Skia.Data.fromBase64(result.base64)
    sourceImage = Skia.Image.MakeImageFromEncoded(encoded)
    if (!sourceImage) throw new Error('图片格式暂不支持')

    const sourceRect = cropRectangle(sourceImage.width(), sourceImage.height(), width, height, settings)
    surface = Skia.Surface.MakeOffscreen(width, height)
    if (!surface) throw new Error('无法创建图片处理画布')
    const canvas = surface.getCanvas()
    canvas.clear(Skia.Color('#00000000'))
    canvas.save()
    canvas.translate(width / 2, height / 2)
    canvas.rotate(settings.rotation, 0, 0)
    canvas.scale(Math.max(1, settings.cropZoom), Math.max(1, settings.cropZoom))
    canvas.drawImageRect(
      sourceImage,
      Skia.XYWHRect(sourceRect.originX, sourceRect.originY, sourceRect.width, sourceRect.height),
      Skia.XYWHRect(-width / 2, -height / 2, width, height),
      Skia.Paint(),
    )
    canvas.restore()
    surface.flush()
    outputImage = surface.makeImageSnapshot()
    const pixels = outputImage.readPixels(0, 0, {
      width,
      height,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    })
    if (!pixels || pixels.length < width * height * 4) throw new Error('无法读取图片像素')
    const samples: BeadRgb[] = []
    const transparent: boolean[] = []
    for (let index = 0; index < width * height; index += 1) {
      const offset = index * 4
      samples.push(adjustedRgb({ r: pixels[offset], g: pixels[offset + 1], b: pixels[offset + 2] }, settings))
      transparent.push(pixels[offset + 3] < 32)
    }
    return generatePatternFromPixels(samples, transparent, settings, palette)
  } finally {
    outputImage?.dispose()
    surface?.dispose()
    sourceImage?.dispose()
    encoded?.dispose()
    rendered?.release()
    context.release()
  }
}
