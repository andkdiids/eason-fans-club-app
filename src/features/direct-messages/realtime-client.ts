import { env } from '@/src/config/env'

/**
 * Realtime transport for private messages.
 *
 * The app reuses the server's existing `/ws` summary channel, authenticated
 * with the mobile Bearer access token. The channel only announces *that*
 * something changed (`changed` + `conversationIds`); message bodies are always
 * fetched over HTTP with a server cursor. That keeps the socket read-only and
 * keeps message content out of an event stream.
 */

export const REALTIME_RECONNECT_DELAYS_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000] as const
export const REALTIME_HEARTBEAT_INTERVAL_MS = 25_000
export const REALTIME_HEARTBEAT_TIMEOUT_MS = 45_000
export const REALTIME_REAUTH_CLOSE_CODE = 4001

export type RealtimeConnectionState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'paused'

export type DirectMessageRealtimeEvent = {
  changed: string[]
  conversationIds: string[]
  directMessages: number
  initial: boolean
}

export type RealtimeSocketLike = {
  readyState: number
  send: (data: string) => void
  close: () => void
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onerror: (() => void) | null
  onclose: ((event: { code?: number }) => void) | null
}

export type RealtimeSocketFactory = (url: string, token: string) => RealtimeSocketLike

type Timers = {
  setTimeout: (handler: () => void, timeout: number) => ReturnType<typeof setTimeout>
  clearTimeout: (handle: ReturnType<typeof setTimeout>) => void
  setInterval: (handler: () => void, timeout: number) => ReturnType<typeof setInterval>
  clearInterval: (handle: ReturnType<typeof setInterval>) => void
}

export type DirectMessageRealtimeOptions = {
  getToken: () => string | null
  onEvent: (event: DirectMessageRealtimeEvent) => void
  onStateChange?: (state: RealtimeConnectionState) => void
  /** Called before a reconnect triggered by an expired access token. */
  onReauthRequired?: () => Promise<void>
  url?: string | null
  socketFactory?: RealtimeSocketFactory
  timers?: Timers
  random?: () => number
}

const OPEN_READY_STATE = 1

export function realtimeSocketUrl(baseUrl: string | null = env.apiBaseUrl): string | null {
  if (!baseUrl) return null
  try {
    const url = new URL(baseUrl)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.pathname = '/ws'
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}

export function reconnectDelayMs(attempt: number, random: () => number = Math.random) {
  const base = REALTIME_RECONNECT_DELAYS_MS[Math.min(Math.max(0, attempt), REALTIME_RECONNECT_DELAYS_MS.length - 1)]
  const jitter = base * 0.2 * (random() * 2 - 1)
  return Math.max(250, Math.round(base + jitter))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

/**
 * Only the summary channel is consumed. Anything malformed is dropped instead
 * of crashing the socket handler mid-frame.
 */
export function parseRealtimeEvent(raw: unknown): DirectMessageRealtimeEvent | null {
  let payload: unknown = raw
  if (typeof raw === 'string') {
    if (raw === 'pong') return null
    try {
      payload = JSON.parse(raw)
    } catch {
      return null
    }
  }
  if (!isRecord(payload)) return null
  const changed = Array.isArray(payload.changed) ? payload.changed.filter((item): item is string => typeof item === 'string') : []
  const conversationIds = Array.isArray(payload.conversationIds)
    ? payload.conversationIds.filter((item): item is string => typeof item === 'string' && item.length > 0 && item.length <= 120)
    : []
  if (payload.type === 'unread-summary') {
    const summary = isRecord(payload.summary) ? payload.summary : null
    if (!summary || typeof summary.directMessages !== 'number' || !Number.isFinite(summary.directMessages)) return null
    return {
      changed,
      conversationIds,
      directMessages: Math.max(0, summary.directMessages),
      initial: payload.initial === true,
    }
  }
  if (payload.type === 'notification-changed') {
    return { changed, conversationIds, directMessages: -1, initial: false }
  }
  return null
}

const defaultTimers: Timers = {
  setTimeout: (handler, timeout) => setTimeout(handler, timeout),
  clearTimeout: (handle) => clearTimeout(handle),
  setInterval: (handler, timeout) => setInterval(handler, timeout),
  clearInterval: (handle) => clearInterval(handle),
}

const defaultSocketFactory: RealtimeSocketFactory = (url, token) => {
  const Ctor = WebSocket as unknown as new (
    url: string,
    protocols?: string | string[] | null,
    options?: { headers?: Record<string, string> },
  ) => RealtimeSocketLike
  return new Ctor(url, null, { headers: { Authorization: `Bearer ${token}` } })
}

export class DirectMessageRealtimeClient {
  private socket: RealtimeSocketLike | null = null
  private reconnectHandle: ReturnType<typeof setTimeout> | null = null
  private heartbeatHandle: ReturnType<typeof setInterval> | null = null
  private lastInboundAt = 0
  private attempt = 0
  private stopped = true
  private paused = false
  private currentState: RealtimeConnectionState = 'idle'
  private readonly timers: Timers
  private readonly socketFactory: RealtimeSocketFactory
  private readonly random: () => number
  private readonly url: string | null

  constructor(private readonly options: DirectMessageRealtimeOptions) {
    this.timers = options.timers || defaultTimers
    this.socketFactory = options.socketFactory || defaultSocketFactory
    this.random = options.random || Math.random
    this.url = options.url === undefined ? realtimeSocketUrl() : options.url
  }

  get state() {
    return this.currentState
  }

  get isOpen() {
    return this.currentState === 'open' && this.socket?.readyState === OPEN_READY_STATE
  }

  start() {
    if (!this.stopped) return
    this.stopped = false
    this.paused = false
    this.attempt = 0
    this.connect()
  }

  stop() {
    this.stopped = true
    this.paused = false
    this.attempt = 0
    this.clearReconnect()
    this.teardownSocket()
    this.setState('idle')
  }

  /** App moved to the background: Android will not keep this socket reliable. */
  pause() {
    if (this.stopped) return
    this.paused = true
    this.clearReconnect()
    this.teardownSocket()
    this.setState('paused')
  }

  /** App returned to the foreground: reconnect immediately. */
  resume() {
    if (this.stopped || !this.paused) return
    this.paused = false
    this.attempt = 0
    this.connect()
  }

  reconnectNow() {
    if (this.stopped) return
    this.paused = false
    this.clearReconnect()
    this.teardownSocket()
    this.attempt = 0
    this.connect()
  }

  private setState(next: RealtimeConnectionState) {
    if (this.currentState === next) return
    this.currentState = next
    this.options.onStateChange?.(next)
  }

  private connect() {
    if (this.stopped || this.paused) return
    const token = this.options.getToken()
    if (!this.url || !token) {
      // Without a token or a configured API base the channel cannot exist.
      // The provider keeps its low-frequency HTTP fallback in that case.
      this.setState('idle')
      return
    }
    this.setState('connecting')
    let socket: RealtimeSocketLike
    try {
      socket = this.socketFactory(this.url, token)
    } catch {
      this.scheduleReconnect()
      return
    }
    this.socket = socket
    this.lastInboundAt = Date.now()

    socket.onopen = () => {
      if (socket !== this.socket) return
      this.attempt = 0
      this.lastInboundAt = Date.now()
      this.setState('open')
      this.startHeartbeat()
    }
    socket.onmessage = (event) => {
      if (socket !== this.socket) return
      this.lastInboundAt = Date.now()
      const parsed = parseRealtimeEvent(event?.data)
      if (parsed) this.options.onEvent(parsed)
    }
    socket.onerror = () => {
      if (socket !== this.socket) return
      // `onclose` follows; reconnecting here would double-schedule.
    }
    socket.onclose = (event) => {
      if (socket !== this.socket) return
      this.socket = null
      this.stopHeartbeat()
      if (this.stopped || this.paused) {
        this.setState(this.paused ? 'paused' : 'idle')
        return
      }
      if (event?.code === REALTIME_REAUTH_CLOSE_CODE && this.options.onReauthRequired) {
        this.setState('reconnecting')
        void this.options.onReauthRequired()
          .catch(() => undefined)
          .then(() => {
            if (this.stopped || this.paused) return
            this.attempt = 0
            this.connect()
          })
        return
      }
      this.scheduleReconnect()
    }
  }

  private scheduleReconnect() {
    if (this.stopped || this.paused) return
    this.teardownSocket()
    this.setState('reconnecting')
    const delay = reconnectDelayMs(this.attempt, this.random)
    this.attempt += 1
    this.clearReconnect()
    this.reconnectHandle = this.timers.setTimeout(() => {
      this.reconnectHandle = null
      this.connect()
    }, delay)
  }

  private startHeartbeat() {
    this.stopHeartbeat()
    this.heartbeatHandle = this.timers.setInterval(() => {
      const socket = this.socket
      if (!socket) return
      if (Date.now() - this.lastInboundAt > REALTIME_HEARTBEAT_TIMEOUT_MS) {
        // A half-open socket on a mobile network never fires `close`; recycle it.
        this.teardownSocket()
        this.scheduleReconnect()
        return
      }
      if (socket.readyState === OPEN_READY_STATE) {
        try {
          socket.send('ping')
        } catch {
          this.teardownSocket()
          this.scheduleReconnect()
        }
      }
    }, REALTIME_HEARTBEAT_INTERVAL_MS)
  }

  private stopHeartbeat() {
    if (!this.heartbeatHandle) return
    this.timers.clearInterval(this.heartbeatHandle)
    this.heartbeatHandle = null
  }

  private clearReconnect() {
    if (!this.reconnectHandle) return
    this.timers.clearTimeout(this.reconnectHandle)
    this.reconnectHandle = null
  }

  private teardownSocket() {
    this.stopHeartbeat()
    const socket = this.socket
    this.socket = null
    if (!socket) return
    socket.onopen = null
    socket.onmessage = null
    socket.onerror = null
    socket.onclose = null
    try {
      socket.close()
    } catch {
      // Closing an already-dead socket is expected.
    }
  }
}
