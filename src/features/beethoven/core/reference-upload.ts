import { File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { phase4Api } from '@/src/api/phase4'
import { resolveImageFilename } from '@/src/lib/image-upload'

export async function makePersistentReference(sourceUri: string) {
  const context = ImageManipulator.manipulate(sourceUri)
  let image: Awaited<ReturnType<typeof context.renderAsync>> | null = null
  try {
    image = await context.renderAsync()
    const ratio = Math.min(1, 1600 / Math.max(image.width, image.height))
    const result = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.86,
      ...(ratio < 1 ? { width: Math.round(image.width * ratio), height: Math.round(image.height * ratio) } : {}),
    })
    const destination = new File(Paths.document, 'beethoven-reference-' + Date.now() + '.jpg')
    destination.create({ intermediates: true, overwrite: true })
    await new File(result.uri).copy(destination)
    return destination.uri
  } finally {
    image?.release()
    context.release()
  }
}

export async function uploadReferenceToExistingUploader(uri: string) {
  const file = new File(uri)
  const form = new FormData()
  const filename = resolveImageFilename(file.name, uri, 'image/jpeg')
  form.append('file', file, filename)
  const result = await phase4Api.uploadContentImage(form)
  return result.url
}
