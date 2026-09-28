import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { preload, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio'
import { useFocusEffect } from 'expo-router'
import { pauseAudio } from '@/src/lib/audio-player'
import { resolveLocalCourseAudio } from './catalog'

export { isLocalCourseAudioAvailable, resolveLocalCourseAudio } from './catalog'

export type LearningAudioResult = 'PLAYING' | 'AUDIO_ASSET_REQUIRED' | 'PLAYBACK_FAILED'

export type LearningAudioProvider = {
  play(audioId: string): Promise<LearningAudioResult>
  pause(): void
  replay(): Promise<LearningAudioResult>
  stop(): void
  preload(audioIds: readonly string[]): Promise<void>
  isPlaying: boolean
  isBuffering: boolean
  error: string | null
  lastAudioId: string | null
}

export function useLearningAudioProvider(): LearningAudioProvider {
  const player = useAudioPlayer(null, { updateInterval: 250 })
  const status = useAudioPlayerStatus(player)
  const [lastAudioId, setLastAudioId] = useState<string | null>(null)

  const pause = useCallback(() => {
    pauseAudio(player)
  }, [player])

  const stop = useCallback(() => {
    pauseAudio(player)
    void player.seekTo(0).catch(() => undefined)
  }, [player])

  const play = useCallback(async (audioId: string): Promise<LearningAudioResult> => {
    const source = resolveLocalCourseAudio(audioId)
    if (!source) return 'AUDIO_ASSET_REQUIRED'

    try {
      await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false })
      player.replace(source as AudioSource)
      player.play()
      setLastAudioId(audioId)
      return 'PLAYING'
    } catch {
      return 'PLAYBACK_FAILED'
    }
  }, [player])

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
  }
}
