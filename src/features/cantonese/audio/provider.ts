import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { File, Paths } from 'expo-file-system'
import { preload, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio'
import { useFocusEffect } from 'expo-router'
import { pauseAudio } from '@/src/lib/audio-player'
import { ApiError, apiClient } from '@/src/api/client'
import { isQaDiagnosticBuildEnabled } from '@/src/lib/qa-diagnostics'
import { resolveLocalCourseAudio } from './catalog'
import { FOUNDATION_PHRASE_AUDIO_ID, FOUNDATION_TONES } from '../foundation'
import { AudioQaTrace, isMp3Header, type AudioQaReport } from './qa-diagnostic'

export { isLocalCourseAudioAvailable, resolveLocalCourseAudio } from './catalog'

export type LearningAudioResult = 'PLAYING' | 'AUDIO_ASSET_REQUIRED' | 'PLAYBACK_FAILED'

const supportedRemoteAudioIds = new Set([FOUNDATION_PHRASE_AUDIO_ID, ...FOUNDATION_TONES.map((tone) => tone.audioId)])

export async function resolveLearningAudioSource(
  audioId: string,
  onResponseStatus?: (status: number) => void,
  approvedReadyServerAsset = false,
): Promise<AudioSource | null> {
  const resolveServer = async () => {
    const response = await apiClient.get<{ audioUrl: string }>(
      '/api/learning/cantonese/audio/' + encodeURIComponent(audioId),
      { authenticated: true, timeoutMs: 30_000, onResponseStatus },
    )
    if (!response || typeof response.audioUrl !== 'string' || !response.audioUrl.startsWith('https://')) return null
    return { uri: response.audioUrl }
  }

  const local = resolveLocalCourseAudio(audioId)
  if (local) return local as AudioSource
  // Bundled Beta audio takes precedence. Remote audio remains authenticated
  // and is available only for approved metadata or the legacy exact allowlist.
  if (approvedReadyServerAsset) return resolveServer()
  if (!supportedRemoteAudioIds.has(audioId)) return null
  return resolveServer()
}

export type LearningAudioProvider = {
  play(audioId: string, options?: { approvedReadyServerAsset?: boolean }): Promise<LearningAudioResult>
  pause(): void
  replay(): Promise<LearningAudioResult>
  stop(): void
  preload(audioIds: readonly string[]): Promise<void>
  isPlaying: boolean
  isBuffering: boolean
  error: string | null
  lastAudioId: string | null
  qaReport: AudioQaReport | null
}

let qaFileSerial = 0

/** QA-only probe: download exactly the tapped audio, never keep a signed URL in the report. */
async function downloadQaAudio(uri: string, audioId: string, trace: AudioQaTrace, publish: () => void): Promise<AudioSource> {
  trace.add('DOWNLOAD_START', 'STARTED')
  publish()
  const response = await fetch(uri)
  trace.setDownloadHttpStatus(response.status)
  if (!response.ok) throw new Error('DOWNLOAD_HTTP_ERROR')
  const length = Number(response.headers.get('content-length'))
  if (Number.isFinite(length) && length > 4_000_000) throw new Error('DOWNLOAD_TOO_LARGE')
  const bytes = new Uint8Array(await response.arrayBuffer())
  trace.add('DOWNLOAD_COMPLETE', 'RECEIVED')
  if (bytes.length < 4 || bytes.length > 4_000_000 || !isMp3Header(bytes)) {
    trace.setDownloadResult(false, bytes.length)
    trace.add('FILE_CHECK', 'INVALID_MP3')
    publish()
    throw new Error('INVALID_MP3')
  }
  const safeName = audioId.replace(/[^a-z0-9.-]/gi, '_')
  const file = new File(Paths.cache, `ecfc-cantonese-qa-${safeName}-${Date.now()}-${++qaFileSerial}.mp3`)
  file.create()
  try {
    file.write(bytes)
    if (!file.exists || file.size !== bytes.length) throw new Error('FILE_SIZE_MISMATCH')
  } catch (error) {
    try { if (file.exists) file.delete() } catch { /* Temporary QA file only. */ }
    throw error
  }
  trace.setDownloadResult(true, file.size)
  trace.add('FILE_CHECK', 'VALID_MP3')
  publish()
  return { uri: file.uri }
}

export function useLearningAudioProvider(): LearningAudioProvider {
  const player = useAudioPlayer(null, { updateInterval: 250 })
  const status = useAudioPlayerStatus(player)
  const [lastAudioId, setLastAudioId] = useState<string | null>(null)
  const [qaReport, setQaReport] = useState<AudioQaReport | null>(null)
  const qaTrace = useRef<AudioQaTrace | null>(null)
  const qaAwaitingPlayer = useRef(false)
  const qaPlayerTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const publishQa = useCallback((trace?: AudioQaTrace) => {
    const current = trace ?? qaTrace.current
    if (current && qaTrace.current === current) setQaReport(current.snapshot())
  }, [])

  useEffect(() => {
    if (!qaAwaitingPlayer.current || !qaTrace.current) return
    const trace = qaTrace.current
    if (status.error) {
      trace.setPlayerError(status.error)
      trace.add('FAILED', 'PLAYER_ERROR')
      trace.setFinalState('FAILED')
      qaAwaitingPlayer.current = false
    } else if (status.isLoaded && status.playing) {
      trace.add('PLAYER_LOADED', 'READY')
      trace.add('PLAYER_PLAYING', 'NATIVE_PLAYING')
      trace.setFinalState('PLAYING')
      qaAwaitingPlayer.current = false
    } else if (status.isLoaded && !trace.snapshot().events.some((event) => event.stage === 'PLAYER_LOADED')) {
      trace.add('PLAYER_LOADED', 'READY')
    }
    if (!qaAwaitingPlayer.current && qaPlayerTimeout.current) {
      clearTimeout(qaPlayerTimeout.current)
      qaPlayerTimeout.current = null
    }
    publishQa()
  }, [status.error, status.isLoaded, status.playing, publishQa])

  const pause = useCallback(() => {
    pauseAudio(player)
  }, [player])

  const stop = useCallback(() => {
    pauseAudio(player)
    void player.seekTo(0).catch(() => undefined)
  }, [player])

  const play = useCallback(async (audioId: string, options?: { approvedReadyServerAsset?: boolean }): Promise<LearningAudioResult> => {
    // Repeated taps on the sound already playing reuse the active player.
    if (lastAudioId === audioId && status.playing) return 'PLAYING'
    const trace = isQaDiagnosticBuildEnabled() && audioId.startsWith('foundation.') ? new AudioQaTrace(audioId) : null
    if (qaPlayerTimeout.current) clearTimeout(qaPlayerTimeout.current)
    qaAwaitingPlayer.current = false
    qaTrace.current = trace
    if (trace) {
      trace.add('TAP', 'STARTED')
      trace.setTokenPresent(Boolean(apiClient.getAccessToken()))
      trace.add('AUTH', trace.snapshot().tokenPresent ? 'BEARER_PRESENT' : 'BEARER_MISSING')
      trace.add('API_REQUEST', 'STARTED')
      publishQa(trace)
    }
    let source: AudioSource | null
    try {
      source = await resolveLearningAudioSource(audioId, trace ? (httpStatus) => {
        trace.addHttpStatus(httpStatus)
        trace.add('API_RESPONSE', `HTTP_${httpStatus}`)
        publishQa(trace)
      } : undefined, options?.approvedReadyServerAsset === true)
    } catch (error) {
      if (trace) {
        if (error instanceof ApiError) {
          trace.setServerCode(error.code)
          if (trace.snapshot().httpStatuses.length === 0) trace.addHttpStatus(error.status)
        }
        trace.add('FAILED', error instanceof ApiError ? 'API_ERROR' : 'API_NETWORK_ERROR')
        trace.setFinalState('FAILED')
        publishQa(trace)
      }
      return 'PLAYBACK_FAILED'
    }
    if (!source) {
      if (trace) {
        trace.add('AUDIO_URL', 'MISSING_OR_INVALID')
        trace.add('FAILED', 'AUDIO_URL_INVALID')
        trace.setFinalState('FAILED')
        publishQa(trace)
      }
      return 'AUDIO_ASSET_REQUIRED'
    }
    if (trace) {
      if (typeof source === 'number') {
        trace.add('AUDIO_URL', 'LOCAL_BUNDLED')
        publishQa(trace)
      } else {
        trace.add('AUDIO_URL', 'HTTPS_RECEIVED')
        publishQa(trace)
        try {
          if (typeof source === 'object' && source !== null && 'uri' in source && typeof source.uri === 'string') {
            source = await downloadQaAudio(source.uri, audioId, trace, () => publishQa(trace))
          } else throw new Error('AUDIO_URL_INVALID')
        } catch (error) {
          trace.setDownloadResult(false, trace.snapshot().fileSize)
          const safeReason = error instanceof Error && ['DOWNLOAD_HTTP_ERROR', 'DOWNLOAD_TOO_LARGE', 'INVALID_MP3', 'FILE_SIZE_MISMATCH', 'AUDIO_URL_INVALID'].includes(error.message)
            ? error.message : 'DOWNLOAD_ERROR'
          trace.add('FAILED', safeReason)
          trace.setFinalState('FAILED')
          publishQa(trace)
          return 'PLAYBACK_FAILED'
        }
      }
    }
    try {
      await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false })
      player.replace(source)
      player.play()
      setLastAudioId(audioId)
      if (trace) {
        trace.add('PLAYER_HANDOFF', 'PLAY_CALLED')
        qaAwaitingPlayer.current = true
        qaPlayerTimeout.current = setTimeout(() => {
          if (!qaAwaitingPlayer.current || qaTrace.current !== trace) return
          trace.setPlayerError('timeout')
          trace.add('FAILED', 'PLAYER_TIMEOUT')
          trace.setFinalState('FAILED')
          qaAwaitingPlayer.current = false
          publishQa(trace)
        }, 15_000)
        publishQa(trace)
      }
      return 'PLAYING'
    } catch (error) {
      if (trace) {
        trace.setPlayerError(error)
        trace.add('FAILED', 'PLAYER_EXCEPTION')
        trace.setFinalState('FAILED')
        publishQa(trace)
      }
      return 'PLAYBACK_FAILED'
    }
  }, [lastAudioId, player, publishQa, status.playing])

  const replay = useCallback(async (): Promise<LearningAudioResult> => {
    if (!lastAudioId) return 'AUDIO_ASSET_REQUIRED'
    return play(lastAudioId)
  }, [lastAudioId, play])

  const preloadSources = useCallback(async (audioIds: readonly string[]) => {
    const sources = audioIds.map(resolveLocalCourseAudio).filter((source): source is Exclude<AudioSource, null> => source !== null)
    await Promise.all(sources.map((source) => preload(source).catch(() => undefined)))
  }, [])

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => undefined)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pauseAudio(player)
    })
    return () => {
      subscription.remove()
      if (qaPlayerTimeout.current) clearTimeout(qaPlayerTimeout.current)
      pauseAudio(player)
    }
  }, [player])

  useFocusEffect(useCallback(() => () => {
    pauseAudio(player)
  }, [player]))

  return {
    play,
    pause,
    replay,
    stop,
    preload: preloadSources,
    isPlaying: status.playing,
    isBuffering: status.isBuffering,
    error: status.error,
    lastAudioId,
    qaReport,
  }
}
