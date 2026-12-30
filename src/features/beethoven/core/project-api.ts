import { apiClient } from '@/src/api/client'
import type { BeadProjectData } from './types'

export type StudioProjectSummary = {
  id: string
  toolSlug: string
  title: string
  description: string | null
  version: number
  thumbnailUrl: string | null
  physicalCoverImage: string | null
  visibility: string
  reviewStatus: string
  createdAt: string
  updatedAt: string
  lastOpenedAt: string | null
  metadata?: { width?: number; height?: number; totalBeads?: number; colorCount?: number }
}

export type StudioProject = StudioProjectSummary & { data: unknown }

export const beethovenProjectApi = {
  list: (page = 1) => apiClient.get<{ projects: StudioProjectSummary[]; page?: number; hasMore?: boolean }>('/api/studio/projects?page='+page, { authenticated: true }),
  get: (id: string) => apiClient.get<{ ok: boolean; project: StudioProject }>(
    '/api/studio/projects/' + encodeURIComponent(id),
    { authenticated: true },
  ),
  save: (input: { projectId?: string; title: string; description?: string | null; physicalCoverImage?: string | null; data: BeadProjectData; thumbnailUrl?: string }) =>
    apiClient.post<{ ok: boolean; project: StudioProject; previewSaved?: boolean }>(
      '/api/studio/projects',
      { ...input, toolSlug: 'beads' },
      { authenticated: true, timeoutMs: 30_000 },
    ),
}
