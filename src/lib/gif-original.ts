import { File, FileMode } from 'expo-file-system'

export const ORIGINAL_GIF_PICKER = { allowsEditing: false, quality: 1 } as const

export class OriginalGifError extends Error {}

export function hasGifSignature(bytes: Uint8Array) {
  return bytes.length >= 6 && bytes[0] === 71 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 56 &&
    (bytes[4] === 55 || bytes[4] === 57) && bytes[5] === 97
}

/** The byte stream selected by the OS is the file passed to multipart. No decode or re-encode. */
export function openOriginalGif(asset: { uri: string; fileName?: string | null }) {
  try {
    const file = new File(asset.uri)
    const size = file.size
    if (!Number.isSafeInteger(size) || size < 6) throw new OriginalGifError('无法读取 GIF 原文件，请重新选择。')
    const handle = file.open(FileMode.ReadOnly)
    try {
      if (!hasGifSignature(handle.readBytes(6))) throw new OriginalGifError('请选择原始 GIF 动图，而不是普通图片。')
    } finally { handle.close() }
    const original = asset.fileName?.trim()
    return { file, size, name: original && /\.gif$/i.test(original) ? original : 'original-image.gif', type: 'image/gif' as const }
  } catch (error) {
    if (error instanceof OriginalGifError) throw error
    throw new OriginalGifError('无法读取 GIF 原文件，请重新选择。')
  }
}
