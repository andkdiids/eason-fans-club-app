import { randomUUID } from 'expo-crypto'
import { File, FileMode, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { detectImageContainer } from './live-photo-probe'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COPY_CHUNK = 256 * 1024
const MAX_EDGE = 2048

/** Preserve a verified Apple content identifier when the HEIC cover is converted. */
export function appleExifSegment(identifier: string) {
  if (!UUID.test(identifier)) throw new Error('LIVE_PHOTO_IDENTIFIER_INVALID')
  const value = `${identifier.toUpperCase()}\0`
  const noteLength = 32 + value.length
  const tiffLength = 44 + noteLength
  const payloadLength = 6 + tiffLength
  const bytes = new Uint8Array(4 + payloadLength)
  const view = new DataView(bytes.buffer)
  const put = (offset: number, value: string) => { for (let index = 0; index < value.length; index++) bytes[offset + index] = value.charCodeAt(index) }
  bytes[0] = 0xff; bytes[1] = 0xe1
  view.setUint16(2, payloadLength + 2)
  put(4, 'Exif\0\0')
  const tiff = 10
  put(tiff, 'MM'); view.setUint16(tiff + 2, 42); view.setUint32(tiff + 4, 8)
  view.setUint16(tiff + 8, 1); view.setUint16(tiff + 10, 0x8769); view.setUint16(tiff + 12, 4)
  view.setUint32(tiff + 14, 1); view.setUint32(tiff + 18, 26)
  view.setUint16(tiff + 26, 1); view.setUint16(tiff + 28, 0x927c); view.setUint16(tiff + 30, 7)
  view.setUint32(tiff + 32, noteLength); view.setUint32(tiff + 36, 44)
  const note = tiff + 44
  put(note, 'Apple iOS\0'); bytes[note + 11] = 1; put(note + 12, 'MM')
  view.setUint16(note + 14, 1); view.setUint16(note + 16, 0x11); view.setUint16(note + 18, 2)
  view.setUint32(note + 20, value.length); view.setUint32(note + 24, 32); put(note + 32, value)
  return bytes
}

function remove(uri?: string) {
  if (!uri) return
  try { const file = new File(uri); if (file.exists) file.delete() } catch { /* best effort cache cleanup */ }
}

function attachIdentifier(uri: string, identifier: string) {
  const source = new File(uri)
  const input = source.open(FileMode.ReadOnly)
  const target = new File(Paths.cache, `live-cover-${randomUUID()}.jpg`)
  let output: ReturnType<File['open']> | undefined
  let complete = false
  try {
    const header = input.readBytes(2)
    if (header[0] !== 0xff || header[1] !== 0xd8) throw new Error('LIVE_PHOTO_COVER_INVALID')
    target.create()
    output = target.open()
    output.writeBytes(header)
    output.writeBytes(appleExifSegment(identifier))
    let remaining = source.size - header.length
    while (remaining > 0) {
      const chunk = input.readBytes(Math.min(COPY_CHUNK, remaining))
      if (!chunk.length) throw new Error('LIVE_PHOTO_COVER_TRUNCATED')
      output.writeBytes(chunk)
      remaining -= chunk.length
    }
    complete = true
    return target.uri
  } finally {
    output?.close()
    input.close()
    if (!complete) remove(target.uri)
  }
}

/** Convert HEIC on the device so the server can process the cover without
 * weakening its image decoder's security limits. The returned file is cached
 * and must be reused on upload retry to keep the server request idempotent. */
export async function prepareLivePhotoCover(input: { uri: string; width?: number; height?: number; appleIdentifier?: string }) {
  const file = new File(input.uri)
  const handle = file.open(FileMode.ReadOnly)
  let head: Uint8Array
  try { head = handle.readBytes(Math.min(file.size, 16)) } finally { handle.close() }
  if (detectImageContainer(head) !== 'heic') return null
  const context = ImageManipulator.manipulate(input.uri)
  let rendered: Awaited<ReturnType<typeof context.renderAsync>> | null = null
  let converted: string | undefined
  try {
    const width = input.width || 0, height = input.height || 0
    if (Math.max(width, height) > MAX_EDGE) context.resize(width >= height ? { width: MAX_EDGE } : { height: MAX_EDGE })
    rendered = await context.renderAsync()
    converted = (await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 })).uri
    if (converted === input.uri) throw new Error('LIVE_PHOTO_COVER_INVALID')
    if (!input.appleIdentifier) return { uri: converted, temporaryUris: [converted] }
    const withIdentifier = attachIdentifier(converted, input.appleIdentifier)
    if (converted !== input.uri) remove(converted)
    converted = undefined
    return { uri: withIdentifier, temporaryUris: [withIdentifier] }
  } catch (error) {
    if (converted !== input.uri) remove(converted)
    throw error
  } finally {
    rendered?.release()
    context.release()
  }
}
