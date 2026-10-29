import { apiClient } from '@/src/api/client'
import { parseUpdateManifest, type UpdateManifest } from './model'

export function getAndroidUpdateManifest() {
  return apiClient.get<UpdateManifest>('/api/app/version?platform=android', {
    authenticated: false, accessToken: null, betaToken: null, betaInstallationId: null,
  }, parseUpdateManifest)
}
