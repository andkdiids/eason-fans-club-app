import { File } from 'expo-file-system'
import { apiClient, ApiError } from './client'

export type LivePhotoAsset = {
  id: string
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED' | 'CANCELLED'
  errorCode?: string | null
  coverUrl: string
  videoUrl: string
}

export type LivePhotoUpload = {
  coverUri: string
  coverName: string
  videoUri?: string
  videoName?: string
  requestId: string
}

export const livePhotoApi = {
  async upload(input: LivePhotoUpload) {
    const form = new FormData()
    form.append('cover', new File(input.coverUri), input.coverName)
    if (input.videoUri) form.append('video', new File(input.videoUri), input.videoName || 'paired.mp4')
    form.append('requestId', input.requestId)
    form.append('manual', '0')
    return apiClient.post<{ asset: LivePhotoAsset }>('/api/media/live-photo', form, { authenticated: true, timeoutMs: 180_000 })
  },
  get: (id: string) => apiClient.get<{ asset: LivePhotoAsset }>(`/api/media/live-photo/${encodeURIComponent(id)}`, { authenticated: true }),
  cancel: (id: string) => apiClient.post(`/api/media/live-photo/${encodeURIComponent(id)}/cancel`, undefined, { authenticated: true }),
  async waitUntilReady(id: string, stillActive: () => boolean) {
    const deadline = Date.now() + 180_000
    while (Date.now() < deadline && stillActive()) {
      const { asset } = await livePhotoApi.get(id)
      if (!stillActive()) break
      if (asset.status === 'READY') return asset
      if (asset.status === 'FAILED' || asset.status === 'CANCELLED') {
        throw new ApiError(422, 'LIVE_PHOTO_PROCESSING_FAILED', '动态照片处理失败，请重试')
      }
      await new Promise(resolve => setTimeout(resolve, 1200))
    }
    throw new ApiError(408, 'LIVE_PHOTO_TIMEOUT', '动态照片仍在处理，请稍后重试')
  },
}
