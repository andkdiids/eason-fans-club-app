export type PlayableAudioSource = {
  uri: string
  headers?: Record<string, string>
}

type AudioPlayerWithSource = {
  replace(source: PlayableAudioSource): void
}

type AudioPlayerWithPause = {
  pause(): void
}

export function replaceAudioSource(
  player: AudioPlayerWithSource,
  source: { uri?: string; headers?: Record<string, string> } | null | undefined,
) {
  const uri = source?.uri
  if (typeof uri !== 'string' || uri.trim().length === 0) return false

  try {
    player.replace({ ...source, uri })
    return true
  } catch {
    return false
  }
}

export function pauseAudio(player: AudioPlayerWithPause) {
  try {
    player.pause()
    return true
  } catch {
    return false
  }
}
