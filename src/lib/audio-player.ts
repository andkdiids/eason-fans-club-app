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

  player.replace({ ...source, uri })
  return true
}

export function pauseAudio(player: AudioPlayerWithPause) {
  player.pause()
}
