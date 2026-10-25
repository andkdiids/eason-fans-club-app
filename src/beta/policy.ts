export function isAppBetaGateRequired(appGateEnabled: boolean, serverRequiresBetaAccess: boolean) {
  return appGateEnabled || serverRequiresBetaAccess
}

export function mayUseCachedGateDisabledGrace(appGateEnabled: boolean, cachedGateDisabled: boolean, withinGrace: boolean) {
  return !appGateEnabled && cachedGateDisabled && withinGrace
}
