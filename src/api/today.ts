import { apiClient } from '@/src/api/client'
import { appendNativeMultipartFile } from '@/src/lib/native-multipart'
import { archivePath, normalizeTodayArchive, normalizeTodayReceipt, normalizeTodayUpload, validateTodayContribution, type TodayContribution, type TodayMonthDay } from '@/src/features/today/model'

export type TodayImageSelection = { uri: string; name: string; mimeType: string; size: number }
export const todayApi = {
  archive: async (date: TodayMonthDay) => normalizeTodayArchive(await apiClient.get<unknown>(archivePath(date), { authenticated: true }), date),
  submit: async (draft: TodayContribution, imageUrl?: string) => normalizeTodayReceipt(await apiClient.post<unknown>('/api/today', { ...validateTodayContribution(draft), ...(imageUrl ? { imageUrl } : {}) }, { authenticated: true })),
  uploadImage: async (selection: TodayImageSelection) => {
    const form = new FormData()
    appendNativeMultipartFile(form, 'file', selection.uri, selection.name, selection.mimeType)
    return normalizeTodayUpload(await apiClient.post<unknown>('/api/uploads/today-image', form, { authenticated: true }))
  },
}
