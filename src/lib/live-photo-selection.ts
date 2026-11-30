import { randomUUID } from 'expo-crypto'
import { File, FileMode, Paths } from 'expo-file-system'
import type { ImagePickerAsset } from 'expo-image-picker'
import { classifySelection, detectImageContainer, detectVideoContainer, inspectSelection } from './live-photo-probe'
import { findHeicMotionRange } from './heic-motion'
import { readAppleStillIdentifier, readAppleVideoIdentifier } from './apple-live-photo'

const HEAD_LIMIT = 512 * 1024
const TAIL_LIMIT = 1024 * 1024
const COPY_CHUNK = 256 * 1024

function inspectFile(asset: ImagePickerAsset) {
  const file = new File(asset.uri)
  const size = file.size
  const handle = file.open(FileMode.ReadOnly)
  try {
    const head = handle.readBytes(Math.min(size, HEAD_LIMIT))
    const imageContainer = detectImageContainer(head)
    const videoContainer = detectVideoContainer(head)
    let tail: Uint8Array | undefined
    if (size > HEAD_LIMIT && videoContainer !== 'unknown') {
      handle.offset = Math.max(HEAD_LIMIT, size - TAIL_LIMIT)
      tail = handle.readBytes(size - handle.offset)
    }
    const readAt = (offset: number, length: number) => {
      handle.offset = offset
      return handle.readBytes(length)
    }
    const appleIdentifier = size <= 20 * 1024 * 1024
      ? imageContainer !== 'unknown' ? readAppleStillIdentifier(size, readAt)
        : videoContainer !== 'unknown' ? readAppleVideoIdentifier(size, readAt) : undefined
      : undefined
    // Some Android document providers omit mimeType for an image. Preserve
    // the previous static-image path while still detecting video by magic.
    const mime = asset.mimeType || (asset.type === 'image' || asset.type === 'livePhoto' ? 'image/*' : undefined)
    return { head, tail, size, mime, appleIdentifier }
  } finally {
    handle.close()
  }
}

function extractHeicMotion(asset: ImagePickerAsset, head: Uint8Array, size: number) {
  if (detectImageContainer(head) !== 'heic') return null
  const input = new File(asset.uri).open(FileMode.ReadOnly)
  try {
    const range = findHeicMotionRange(size, (offset, length) => {
      input.offset = offset
      return input.readBytes(length)
    })
    if (!range) return null
    const token = randomUUID()
    const cover = new File(Paths.cache, `live-cover-${token}.heic`)
    const video = new File(Paths.cache, `live-video-${token}.mp4`)
    const copy = (target: File, start: number, length: number) => {
      target.create()
      const output = target.open()
      try {
        input.offset = start
        let remaining = length
        while (remaining > 0) {
          const bytes = input.readBytes(Math.min(COPY_CHUNK, remaining))
          if (!bytes.length) throw new Error('HEIC_TRUNCATED')
          output.writeBytes(bytes)
          remaining -= bytes.length
        }
      } finally {
        output.close()
      }
    }
    try {
      copy(cover, 0, range.coverLength)
      copy(video, range.videoStart, range.videoLength)
      return { coverUri: cover.uri, videoUri: video.uri }
    } catch (error) {
      if (cover.exists) cover.delete()
      if (video.exists) video.delete()
      throw error
    }
  } finally {
    input.close()
  }
}

export type SelectedPostMedia = {
  asset: ImagePickerAsset
  kind: 'image' | 'live-photo'
  size: number
  video?: ImagePickerAsset
  extracted?: { coverUri: string; videoUri: string }
  appleIdentifier?: string
  requestId: string
}

export function classifyPostSelection(assets: ImagePickerAsset[]) {
  const inspected = assets.map(inspectFile)
  const classified = classifySelection(inspected)
  const media: SelectedPostMedia[] = []
  let missingVideo = false
  let unsupported = 0
  try {
    for (let index = 0; index < assets.length; index++) {
      const item = classified[index]
      if (item.kind === 'video') {
        if (!classified.some(candidate => candidate.pairedVideoIndex === index)) unsupported++
        continue
      }
      const explicitPair = assets[index].pairedVideoAsset
      const explicitIdentifier = explicitPair && item.appleIdentifier ? inspectSelection(inspectFile(explicitPair)).appleIdentifier : undefined
      if (item.appleIdentifier && explicitIdentifier && item.appleIdentifier !== explicitIdentifier.toLowerCase()) {
        missingVideo = true
        unsupported++
        continue
      }
      const invalidMotion = item.motionPhotoClaimed && item.kind === 'image'
      if (item.kind === 'unsupported' || ((item.notifyMissingVideo || invalidMotion) && !explicitPair)) {
        missingVideo ||= Boolean(item.notifyMissingVideo || invalidMotion)
        unsupported++
        continue
      }
      const extracted = item.kind === 'image' && !explicitPair && inspected[index].size <= 20 * 1024 * 1024
        ? extractHeicMotion(assets[index], inspected[index].head, inspected[index].size)
        : null
      const videoIndex = item.pairedVideoIndex
      if (assets[index].type === 'livePhoto' && !explicitPair && videoIndex === undefined && !extracted && item.kind !== 'live-photo') {
        missingVideo = true
        continue
      }
      const videoSize = explicitPair ? new File(explicitPair.uri).size : videoIndex === undefined ? 0 : inspected[videoIndex].size
      media.push({
        asset: assets[index],
        kind: item.kind === 'live-photo' || explicitPair || extracted ? 'live-photo' : 'image',
        size: inspected[index].size + videoSize,
        video: explicitPair || (videoIndex === undefined ? undefined : assets[videoIndex]),
        extracted: extracted || undefined,
        appleIdentifier: item.appleIdentifier && (explicitPair ? explicitIdentifier?.toLowerCase() === item.appleIdentifier : item.pairing === 'APPLE')
          ? item.appleIdentifier : undefined,
        requestId: randomUUID(),
      })
    }
  } catch (error) {
    // If any later selection fails, discard only the temporary files this
    // selection created; otherwise they remain inaccessible in the cache.
    for (const item of media) {
      if (!item.extracted) continue
      for (const uri of Object.values(item.extracted)) {
        const file = new File(uri)
        if (file.exists) file.delete()
      }
    }
    throw error
  }
  return { media, missingVideo, unsupported }
}
