export const PLAZA_NORMAL_MEDIA_ASPECT_RATIO = 0.82
export const GENERATED_TEXT_CARD_WIDTH = 1080
export const GENERATED_TEXT_CARD_HEIGHT = 1317
export const GENERATED_TEXT_CARD_FILE_MARKER = 'ecfc-text-card-v1'

export function plazaTextContentAreaHeight(columnWidth: number) {
  return Math.max(1, columnWidth / PLAZA_NORMAL_MEDIA_ASPECT_RATIO)
}

export function plazaPostImageAspectRatio(post: {
  cover?: { url?: string; width?: number | null; height?: number | null } | null
  media?: { type?: string; width?: number | null; height?: number | null }[]
}) {
  const image = post.media?.find((media) => media.type === 'image')
  const width = post.cover?.width || image?.width
  const height = post.cover?.height || image?.height
  return width && height && width > 0 && height > 0 ? width / height : PLAZA_NORMAL_MEDIA_ASPECT_RATIO
}

export function isGeneratedTextCardMedia(input: {
  url?: string | null
  width?: number | null
  height?: number | null
}) {
  if (input.url?.includes(GENERATED_TEXT_CARD_FILE_MARKER)) return true
  return input.width === GENERATED_TEXT_CARD_WIDTH && input.height === GENERATED_TEXT_CARD_HEIGHT
}
