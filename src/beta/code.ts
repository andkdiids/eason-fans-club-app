export const BETA_INVITE_CODE_MAX_LENGTH = 19

export function formatBetaCode(value: string) {
  const compact = value.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const body = compact.startsWith('ECFC') ? compact.slice(4) : compact
  return `ECFC-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`.replace(/-+$/, '')
}
