export function isQaDiagnosticsEnabled() {
  return (typeof __DEV__ !== 'undefined' && __DEV__) || process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS === '1'
}

export function logQaDiagnostic(scope: string, details: Record<string, unknown>) {
  if (isQaDiagnosticsEnabled()) console.info(`[ECFC QA] ${scope}`, details)
}
