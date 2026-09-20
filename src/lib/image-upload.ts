const MIME_BY_EXTENSION: Record<string, string> = {
  avif: 'image/avif',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

function uriExtension(uri: string) {
  const lastPathPart = uri.split('?')[0].split('#')[0].split('/').pop() || ''
  const extension = lastPathPart.split('.').pop()?.toLowerCase() || ''
  return /^[a-z0-9]+$/.test(extension) ? extension : ''
}

function normalizedMimeType(type?: string | null) {
  const normalized = type?.split(';')[0].trim().toLowerCase()
  return normalized && Object.values(MIME_BY_EXTENSION).includes(normalized) ? normalized : undefined
}

export function resolveImageMimeType(type: string | null | undefined, uri: string) {
  return normalizedMimeType(type) || MIME_BY_EXTENSION[uriExtension(uri)] || 'image/jpeg'
}

export function resolveImageFilename(name: string | null | undefined, uri: string, mimeType: string) {
  const candidate = name?.trim()
  if (candidate) return candidate

  const uriExt = uriExtension(uri)
  if (uriExt && MIME_BY_EXTENSION[uriExt]) return `image-upload.${uriExt === 'jpeg' ? 'jpg' : uriExt}`

  const mimeExt = mimeType.split('/')[1]?.split(';')[0].toLowerCase()
  return `image-upload.${mimeExt === 'jpeg' ? 'jpg' : mimeExt || 'jpg'}`
}
