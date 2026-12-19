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

const LIVE_PHOTO_TOTAL_MS = 90_000

export function withNativeLivePhotoDeadline<T>(operation: () => Promise<T>, timeoutMs = LIVE_PHOTO_TOTAL_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new ApiError(408, 'LIVE_PHOTO_TIMEOUT', '动态照片处理超时')), timeoutMs)
    Promise.resolve().then(operation).then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

export const livePhotoApi = {
  async upload(input: LivePhotoUpload) {
    const form = new FormData()
    form.append('cover', new File(input.coverUri), input.coverName)
    if (input.videoUri) form.append('video', new File(input.videoUri), input.videoName || 'paired.mp4')
    form.append('requestId', input.requestId)
    form.append('manual', '0')
    return apiClient.post<{ asset: LivePhotoAsset }>('/api/media/live-photo', form, { authenticated: true, timeoutMs: 55_000 })
  },
  get: (id: string, timeoutMs = 12_000) => apiClient.get<{ asset: LivePhotoAsset }>(`/api/media/live-photo/${encodeURIComponent(id)}`, { authenticated: true, timeoutMs }),
  cancel: (id: string) => apiClient.post(`/api/media/live-photo/${encodeURIComponent(id)}/cancel`, undefined, { authenticated: true }),
  async waitUntilReady(id: string, stillActive: () => boolean) {
    const deadline = Date.now() + LIVE_PHOTO_TOTAL_MS
    while (Date.now() < deadline && stillActive()) {
      const { asset } = await livePhotoApi.get(id, Math.max(1, Math.min(12_000, deadline - Date.now())))
      if (!stillActive()) break
      if (asset.status === 'READY') return asset
      if (asset.status === 'FAILED' || asset.status === 'CANCELLED') {
        throw new ApiError(422, 'LIVE_PHOTO_PROCESSING_FAILED', '动态照片处理失败，请重试')
      }
      await new Promise(resolve => setTimeout(resolve, Math.max(0, Math.min(1200, deadline - Date.now()))))
    }
    throw new ApiError(408, 'LIVE_PHOTO_TIMEOUT', '动态照片仍在处理，请稍后重试')
  },
}
