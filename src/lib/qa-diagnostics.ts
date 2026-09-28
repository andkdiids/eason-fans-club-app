export function isQaDiagnosticsEnabled() {
  return (typeof __DEV__ !== 'undefined' && __DEV__) || process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS === '1'
}

export function isQaDiagnosticBuildEnabled() {
  return process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS === '1'
}

export type QaHttpStatus = number | 'NETWORK_ERROR' | 'UNKNOWN' | 'N/A'

export type QaRequestFailureDetails = {
  code: string | null
  tokenPresent: boolean
  initialStatus: QaHttpStatus
  errorClass: 'AUTH_ERROR' | 'NETWORK_ERROR' | 'SERVER_ERROR' | 'PARSE_ERROR' | 'UNKNOWN_ERROR'
  refreshAttempted: 'YES' | 'NO' | 'UNKNOWN'
  retryTokenPresent: 'YES' | 'NO' | 'N/A'
  retryStatus: QaHttpStatus
}

export function getQaRequestFailureDetails(error: unknown, fallbackTokenPresent: boolean): QaRequestFailureDetails | null {
  if (!error || typeof error !== 'object') return null
  const source = error as {
    status?: unknown
    code?: unknown
    requestTokenPresent?: unknown
    authRetryDiagnostic?: {
      initialStatus?: unknown
      refreshAttempted?: unknown
      retryTokenPresent?: unknown
      retryStatus?: unknown
    }
  }
  const status = typeof source.status === 'number' ? source.status : null
  const retry = source.authRetryDiagnostic
  const initialStatus = typeof retry?.initialStatus === 'number' ? retry.initialStatus : status
  const retryStatus = typeof retry?.retryStatus === 'number' ? retry.retryStatus : null
  const code = typeof source.code === 'string' ? source.code : ''
  const finalStatus = retryStatus ?? status
  const errorClass = code === 'PARSE_ERROR'
    ? 'PARSE_ERROR'
    : finalStatus === 0
      ? 'NETWORK_ERROR'
      : finalStatus === 401 || finalStatus === 403
        ? 'AUTH_ERROR'
        : finalStatus !== null && finalStatus >= 500
          ? 'SERVER_ERROR'
          : 'UNKNOWN_ERROR'

  const toDisplayStatus = (value: number | null): QaHttpStatus => value === null
    ? 'UNKNOWN'
    : value === 0
      ? 'NETWORK_ERROR'
      : value

  return {
    code: /^[A-Z][A-Z0-9_]{0,63}$/.test(code) ? code : null,
    tokenPresent: typeof source.requestTokenPresent === 'boolean' ? source.requestTokenPresent : fallbackTokenPresent,
    initialStatus: toDisplayStatus(initialStatus),
    errorClass,
    refreshAttempted: retry?.refreshAttempted === true ? 'YES' : status === 401 ? 'UNKNOWN' : 'NO',
    retryTokenPresent: retry?.refreshAttempted === true
      ? retry.retryTokenPresent === true ? 'YES' : 'NO'
      : 'N/A',
    retryStatus: retry?.refreshAttempted === true ? toDisplayStatus(retryStatus) : 'N/A',
  }
}

export function formatQaRequestFailure(details: QaRequestFailureDetails) {
  const retry = details.refreshAttempted === 'YES'
    ? ` · Refresh ${details.refreshAttempted} · Retry token ${details.retryTokenPresent} · Retry HTTP ${details.retryStatus}`
    : details.refreshAttempted === 'UNKNOWN' ? ' · Refresh UNKNOWN' : ''
  return `QA · Token ${details.tokenPresent ? 'YES' : 'NO'} · HTTP ${details.initialStatus} · ${details.errorClass}${details.code ? ` · ${details.code}` : ''}${retry}`
}

export function logQaDiagnostic(scope: string, details: Record<string, unknown>) {
  if (isQaDiagnosticsEnabled()) console.info(`[ECFC QA] ${scope}`, details)
}
