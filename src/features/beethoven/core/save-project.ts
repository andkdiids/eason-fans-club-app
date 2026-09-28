import { beethovenProjectApi } from './project-api'
import { exportPatternThumbnailDataUrl, referenceLayerFromStack } from './renderer'
import { uploadReferenceToExistingUploader } from './reference-upload'
import type { BeadProjectData } from './types'

export async function saveBeethovenProject(input: {
  projectId?: string
  title: string
  data: BeadProjectData
}) {
  let data = input.data
  const reference = referenceLayerFromStack(data.layers)
  if (reference?.imageUrl && /^(file|content):\/\//i.test(reference.imageUrl)) {
    const remoteUrl = await uploadReferenceToExistingUploader(reference.imageUrl)
    data = {
      ...data,
      layers: {
        ...data.layers,
        layers: data.layers.layers.map((layer) => layer.kind === 'reference-image'
          ? { ...layer, imageUrl: remoteUrl }
          : layer),
      },
    }
  }
  let thumbnailUrl: string | undefined
  try { thumbnailUrl = exportPatternThumbnailDataUrl(data.pattern) } catch {}
  const result = await beethovenProjectApi.save({
    projectId: input.projectId,
    title: input.title || '未命名作品',
    data,
    thumbnailUrl,
  })
  return { project: result.project, data }
}
