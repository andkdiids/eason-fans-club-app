export function shouldPersistPostDraft(input: {
  title: string
  content: string
  imageUrls: readonly string[]
}) {
  return input.title.trim().length > 0
    || input.content.trim().length > 0
    || input.imageUrls.some((url) => url.trim().length > 0)
}
