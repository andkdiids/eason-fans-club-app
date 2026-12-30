import { randomUUID } from 'expo-crypto'
import { File, FileMode, Paths } from 'expo-file-system'
import type { ImagePickerAsset } from 'expo-image-picker'
import { classifySelection, detectImageContainer, detectVideoContainer, inspectSelection } from './live-photo-probe'
import { findHeicMotionRange } from './heic-motion'
import { readAppleStillIdentifier, readAppleVideoIdentifier } from './apple-live-photo'

const HEAD_LIMIT = 512 * 1024
const TAIL_LIMIT = 1024 * 1024
const COPY_CHUNK = 256 * 1024
const MAX_LIVE_BYTES = 20 * 1024 * 1024
export const LIVE_PHOTO_STATIC_NOTICE = '未能讀取實況效果，已自動轉為普通圖片。'

function inspectFile(asset: ImagePickerAsset) {
  const file = new File(asset.uri)
  const size = file.size
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error('MEDIA_UNREADABLE')
  const handle = file.open(FileMode.ReadOnly)
  try {
    const head = handle.readBytes(Math.min(size, HEAD_LIMIT))
    if (!head.length) throw new Error('MEDIA_UNREADABLE')
    const imageContainer = detectImageContainer(head)
    const videoContainer = detectVideoContainer(head)
    let tail: Uint8Array | undefined
    let appleIdentifier: string | undefined
    let dynamicUnavailable = false
    try {
      if (size > HEAD_LIMIT && videoContainer !== 'unknown') {
        handle.offset = Math.max(HEAD_LIMIT, size - TAIL_LIMIT)
        tail = handle.readBytes(size - handle.offset)
      }
      const readAt = (offset: number, length: number) => {
        handle.offset = offset
        return handle.readBytes(length)
      }
      appleIdentifier = size <= MAX_LIVE_BYTES
        ? imageContainer !== 'unknown' ? readAppleStillIdentifier(size, readAt)
          : videoContainer !== 'unknown' ? readAppleVideoIdentifier(size, readAt) : undefined
        : undefined
    } catch {
      // The still/header survived even if optional paired metadata did not.
      dynamicUnavailable = true
    }
    // Some Android document providers omit mimeType for an image. Preserve
    // the previous static-image path while still detecting video by magic.
    const mime = asset.mimeType || (asset.type === 'image' || asset.type === 'livePhoto' ? 'image/*' : undefined)
    return { head, tail, size, mime, appleIdentifier, dynamicUnavailable }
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
  kind: 'image' | 'live-photo' | 'video'
  size: number
  video?: ImagePickerAsset
  extracted?: { coverUri: string; videoUri: string }
  appleIdentifier?: string
  requestId: string
  staticFallback?: boolean
}

export function classifyPostSelection(assets: ImagePickerAsset[]) {
  const inspected = assets.map(asset => {
    try { return inspectFile(asset) } catch { return null }
  })
  const classified = classifySelection(inspected.map(item => item || { head: new Uint8Array(), size: 0 }))
  const media: SelectedPostMedia[] = []
  let missingVideo = false
  let unsupported = 0
  let unreadable = 0
  for (let index = 0; index < assets.length; index++) {
    const asset = assets[index]
    const header = inspected[index]
    const item = classified[index]
    if (!header) { unreadable++; continue }
    if (item.kind === 'video') {
      if (!classified.some(candidate => candidate.pairedVideoIndex === index)) media.push({asset,kind:'video',size:header.size,requestId:randomUUID()})
      continue
    }
    if (item.kind === 'unsupported') { unsupported++; continue }
    const addStill = (staticFallback: boolean) => {
      if (staticFallback) missingVideo = true
      media.push({ asset, kind: 'image', size: header.size, requestId: randomUUID(), ...(staticFallback ? { staticFallback: true } : {}) })
    }

    const explicitPair = asset.pairedVideoAsset
    const videoIndex = item.pairedVideoIndex
    const video = explicitPair || (videoIndex === undefined ? undefined : assets[videoIndex])
    let videoSize = videoIndex === undefined ? 0 : inspected[videoIndex]?.size ?? 0
    let explicitIdentifier: string | undefined
    if (explicitPair) {
      try {
        const explicit = inspectFile(explicitPair)
        const metadata = inspectSelection(explicit)
        explicitIdentifier = metadata.appleIdentifier?.toLowerCase()
        if (explicit.dynamicUnavailable || metadata.videoContainer === 'unknown'
          || (item.appleIdentifier && explicitIdentifier && item.appleIdentifier !== explicitIdentifier)) {
          addStill(true)
          continue
        }
        videoSize = explicit.size
      } catch {
        addStill(true)
        continue
      }
    }
    if (header.dynamicUnavailable && item.kind !== 'live-photo' && !video) {
      addStill(asset.type === 'livePhoto' || item.notifyMissingVideo === true || item.motionPhotoClaimed === true)
      continue
    }
    let extracted: NonNullable<SelectedPostMedia['extracted']> | null = null
    if (item.kind === 'image' && !video && header.size <= MAX_LIVE_BYTES) {
      try { extracted = extractHeicMotion(asset, header.head, header.size) }
      catch { addStill(true); continue }
    }
    if (item.kind !== 'live-photo' && !video && !extracted) {
      addStill(asset.type === 'livePhoto' || item.notifyMissingVideo === true || item.motionPhotoClaimed === true)
      continue
    }
    if (!extracted && header.size + videoSize > MAX_LIVE_BYTES) {
      addStill(true)
      continue
    }
    media.push({
      asset, kind: 'live-photo', size: header.size + videoSize, video, extracted: extracted || undefined,
      appleIdentifier: item.appleIdentifier && (explicitPair ? explicitIdentifier === item.appleIdentifier : item.pairing === 'APPLE')
        ? item.appleIdentifier : undefined,
      requestId: randomUUID(),
    })
  }
  return { media, missingVideo, unsupported, unreadable }
}
