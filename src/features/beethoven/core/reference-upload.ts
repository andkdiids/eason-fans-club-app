import { File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { phase4Api } from '@/src/api/phase4'
import { resolveImageFilename } from '@/src/lib/image-upload'
import { randomUUID } from 'expo-crypto'
import { requireStudioSession,ownedStudioReferenceName,ownedStudioReferenceUri } from './studio-ownership'

export async function makePersistentReference(sourceUri: string,ownerId:string|null,current:()=>boolean) {
  requireStudioSession(current)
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
    requireStudioSession(current)
    const destination = new File(Paths.document, ownedStudioReferenceName(ownerId,randomUUID()))
    destination.create({ intermediates: true, overwrite: true })
    await new File(result.uri).copy(destination)
    if(!current()){if(destination.exists)destination.delete();requireStudioSession(current)}
    return destination.uri
  } finally {
    image?.release()
    context.release()
  }
}

export async function uploadReferenceToExistingUploader(uri: string,ownerId:string|null,current:()=>boolean) {
  requireStudioSession(current)
  if(!ownedStudioReferenceUri(uri,Paths.document.uri,ownerId))throw Error('参考图无法验证所属账号。')
  const file = new File(uri)
  const form = new FormData()
  const filename = resolveImageFilename(file.name, uri, 'image/jpeg')
  form.append('file', file, filename)
  requireStudioSession(current)
  const result = await phase4Api.uploadContentImage(form)
  requireStudioSession(current)
  return result.url
}
