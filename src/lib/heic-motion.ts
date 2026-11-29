import { detectVideoContainer } from './live-photo-probe'

export type HeicMotionRange = { coverLength: number; videoStart: number; videoLength: number }

/** Walk complete top-level HEIF boxes. Android Motion Photo 1.0 places the
 * paired MP4 inside the final mpvd box. The server still validates and
 * transcodes both resources after upload. */
export function findHeicMotionRange(size: number, read: (offset: number, length: number) => Uint8Array): HeicMotionRange | null {
  if (!Number.isSafeInteger(size) || size < 24) return null
  let offset = 0
  for (let boxes = 0; boxes < 4096 && offset + 8 <= size; boxes++) {
    const header = read(offset, Math.min(16, size - offset))
    if (header.length < 8) throw new Error('HEIC_TRUNCATED')
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength)
    let length = view.getUint32(0)
    const kind = String.fromCharCode(...header.slice(4, 8))
    let headerLength = 8
    if (length === 1) {
      if (header.length < 16) throw new Error('HEIC_TRUNCATED')
      length = view.getUint32(8) * 0x100000000 + view.getUint32(12)
      headerLength = 16
    } else if (length === 0) {
      length = size - offset
    }
    if (!Number.isSafeInteger(length) || length < headerLength || length > size - offset) throw new Error('HEIC_INVALID_BOX')
    if (kind === 'mpvd') {
      const videoStart = offset + headerLength
      const videoLength = length - headerLength
      if (offset === 0 || offset + length !== size || videoLength < 16 ||
          detectVideoContainer(read(videoStart, Math.min(videoLength, 64))) === 'unknown') throw new Error('HEIC_INVALID_MOTION_VIDEO')
      return { coverLength: offset, videoStart, videoLength }
    }
    offset += length
  }
  if (offset !== size) throw new Error('HEIC_INVALID_BOX')
  return null
}
