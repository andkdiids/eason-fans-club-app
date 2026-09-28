import type { MobileEcenterFeature } from '@/src/lib/phase6a'

// The authenticated E-center response is filtered by the Server's real admin
// permission check. Mobile never promotes a local shortcut into this role.
export function hasNativeAdminAccess(features: readonly MobileEcenterFeature[]): boolean {
  return features.some((feature) =>
    feature.featureKey === 'ADMIN'
    && feature.requiresAdmin === true
    && feature.isEnabled !== false
    && feature.showInCenter !== false,
  )
}
