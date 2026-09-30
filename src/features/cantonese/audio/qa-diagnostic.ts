/** Only fixed, non-identifying fields may leave the device in a QA report. */
export type AudioQaStage =
  | 'TAP' | 'AUTH' | 'API_REQUEST' | 'API_RESPONSE' | 'AUDIO_URL'
  | 'DOWNLOAD_START' | 'DOWNLOAD_COMPLETE' | 'FILE_CHECK'
  | 'PLAYER_HANDOFF' | 'PLAYER_LOADED' | 'PLAYER_PLAYING' | 'FAILED'

export type AudioQaEvent = { stage: AudioQaStage; result: string; elapsedMs: number; durationMs: number }
export type AudioQaReport = {
  audioId: string
  tokenPresent: boolean | null
  httpStatuses: number[]
  serverCode: string | null
  downloadHttpStatus: number | null
  downloadSucceeded: boolean | null
  fileSize: number | null
  playerErrorType: string | null
  finalState: 'IN_PROGRESS' | 'PLAYING' | 'FAILED'
  events: AudioQaEvent[]
}

const safeAudioId = (value: string) => /^foundation\.(?:tone\.(?:faan1|ke2|zoeng3|ngau4|naam5|min6|bat1|hek3|laat6)|phrase)$/.test(value)
  ? value : 'OTHER'

export function safeAudioErrorCode(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(value) ? value : null
}

export function audioPlayerErrorType(value: unknown): string {
  const message = value instanceof Error ? value.message : typeof value === 'string' ? value : ''
  if (/certificate|ssl|tls/i.test(message)) return 'TLS'
  if (/timeout|timed out/i.test(message)) return 'TIMEOUT'
  if (/decoder|codec|format|unrecognized|unsupported/i.test(message)) return 'DECODER'
  if (/network|connect|host|socket|http/i.test(message)) return 'NETWORK'
  if (/permission|denied|unauthorized/i.test(message)) return 'PERMISSION'
  if (/source|file|uri/i.test(message)) return 'SOURCE'
  return 'UNKNOWN'
}

export function isMp3Header(bytes: Uint8Array): boolean {
  return (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33)
    || (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
}

export class AudioQaTrace {
  private readonly startedAt: number
  private value: AudioQaReport

  constructor(audioId: string, now = Date.now()) {
    this.startedAt = now
    this.value = {
      audioId: safeAudioId(audioId), tokenPresent: null, httpStatuses: [], serverCode: null,
      downloadHttpStatus: null, downloadSucceeded: null, fileSize: null,
      playerErrorType: null, finalState: 'IN_PROGRESS', events: [],
    }
  }

  add(stage: AudioQaStage, result: string, now = Date.now()) {
    const elapsedMs = Math.max(0, now - this.startedAt)
    const previous = this.value.events.length ? this.value.events[this.value.events.length - 1].elapsedMs : 0
    this.value.events.push({ stage, result: safeAudioErrorCode(result) || 'RECORDED', elapsedMs, durationMs: Math.max(0, elapsedMs - previous) })
  }

  setTokenPresent(value: boolean) { this.value.tokenPresent = value }
  addHttpStatus(value: number) { if (Number.isInteger(value) && value >= 0 && value <= 599) this.value.httpStatuses.push(value) }
  setServerCode(value: unknown) { this.value.serverCode = safeAudioErrorCode(value) }
  setDownloadHttpStatus(value: number) { if (Number.isInteger(value) && value >= 0 && value <= 599) this.value.downloadHttpStatus = value }
  setDownloadResult(succeeded: boolean, size: number | null) {
    this.value.downloadSucceeded = succeeded
    this.value.fileSize = size !== null && Number.isSafeInteger(size) && size >= 0 ? size : null
  }
  setPlayerError(value: unknown) { this.value.playerErrorType = audioPlayerErrorType(value) }
  setFinalState(value: AudioQaReport['finalState']) { this.value.finalState = value }

  snapshot(): AudioQaReport {
    return { ...this.value, httpStatuses: [...this.value.httpStatuses], events: [...this.value.events] }
  }
}

export function formatAudioQaReport(report: AudioQaReport): string {
  return [
    'ECFC CANTONESE AUDIO QA',
    `audioId=${report.audioId}`,
    `tokenPresent=${report.tokenPresent === null ? 'UNKNOWN' : report.tokenPresent ? 'YES' : 'NO'}`,
    `apiHttp=${report.httpStatuses.length ? report.httpStatuses.join(' -> ') : 'NO_RESPONSE'}`,
    `serverCode=${report.serverCode ?? 'NONE'}`,
    `downloadHttp=${report.downloadHttpStatus ?? 'NOT_OBSERVED'}`,
    `downloadSucceeded=${report.downloadSucceeded === null ? 'NOT_STARTED' : report.downloadSucceeded ? 'YES' : 'NO'}`,
    `fileSize=${report.fileSize ?? 'UNKNOWN'}`,
    `playerErrorType=${report.playerErrorType ?? 'NONE'}`,
    `finalState=${report.finalState}`,
    ...report.events.map((event) => `${event.elapsedMs}ms (+${event.durationMs}ms) ${event.stage} ${event.result}`),
  ].join('\n')
}
