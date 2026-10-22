import * as ImagePicker from 'expo-image-picker'
import { File } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { resolveImageFilename, resolveImageMimeType } from '@/src/lib/image-upload'

const COMPRESS_THRESHOLD = 5 * 1024 * 1024
const TARGET_BYTES = 4 * 1024 * 1024
const MAX_INPUT_BYTES = 20 * 1024 * 1024

export async function prepareTopicActivityImage(uri: string, filename: string, mimeType: string) {
  const normalizedMime = resolveImageMimeType(mimeType, uri)
  const original = new File(uri)
  if (!Number.isFinite(original.size) || original.size <= 0) throw new Error('请选择有效图片')
  if (original.size > MAX_INPUT_BYTES) throw new Error('单张图片不能超过 20MB，请选择较小的图片')
  if (normalizedMime === 'image/gif') return { uri, name: resolveImageFilename(filename, uri, normalizedMime), mimeType: normalizedMime }
  const heif = normalizedMime === 'image/heic' || normalizedMime === 'image/heif'
  if (!heif && original.size <= COMPRESS_THRESHOLD) return { uri, name: resolveImageFilename(filename, uri, normalizedMime), mimeType: normalizedMime }

  const outputFormat = heif || normalizedMime === 'image/jpeg' || normalizedMime === 'image/jpg' ? SaveFormat.JPEG : SaveFormat.WEBP
  const outputMime = outputFormat === SaveFormat.JPEG ? 'image/jpeg' : 'image/webp'
  const extension = outputFormat === SaveFormat.JPEG ? 'jpg' : 'webp'
  const attempts = original.size > COMPRESS_THRESHOLD ? [
    { maxDimension: 1600, quality: 0.82 },
    { maxDimension: 1400, quality: 0.76 },
    { maxDimension: 1200, quality: 0.68 },
    { maxDimension: 1000, quality: 0.6 },
  ] : [{ maxDimension: 1600, quality: 0.82 }]

  for (const attempt of attempts) {
    const context = ImageManipulator.manipulate(uri)
    let rendered: Awaited<ReturnType<typeof context.renderAsync>> | null = null
    try {
      rendered = await context.renderAsync()
      const reduction = Math.min(1, attempt.maxDimension / Math.max(rendered.width, rendered.height))
      const width = Math.max(1, Math.round(rendered.width * reduction))
      const height = Math.max(1, Math.round(rendered.height * reduction))
      const result = await rendered.saveAsync({ format: outputFormat, compress: attempt.quality, ...(reduction < 1 ? { width, height } : {}) })
      const output = new File(result.uri)
      if (output.size <= TARGET_BYTES || original.size <= COMPRESS_THRESHOLD) {
        const base = resolveImageFilename(filename, uri, normalizedMime).replace(/\.[^.]+$/, '') || 'topic-activity-image'
        return { uri: result.uri, name: `${base}.${extension}`, mimeType: outputMime }
      }
    } catch (error) {
      // If the device-side image decoder cannot handle HEIC/HEIF, send the
      // size-limited original for the server's Sharp/libheif normalization.
      if (heif) return { uri, name: resolveImageFilename(filename, uri, normalizedMime), mimeType: normalizedMime }
      throw error
    } finally {
      rendered?.release()
      context.release()
    }
  }
  throw new Error('图片压缩后仍超过 4MB，请选择较小的照片')
}

/** Shared native picker used by the legacy form and V2 proof tasks. */
export async function selectTopicActivityImages(room: number, multiple = true) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!permission.granted) throw new Error('需要照片权限，请在设置中允许选择照片')
  return ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: multiple, selectionLimit: Math.max(1, room), quality: 1,
  })
}
