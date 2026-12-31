export type EasMusicPlaybackResponse = {
  ok: boolean
  url: string
  isFullPlayback: boolean
}

/** Existing server-granted capability, never a client grant. */
export function musicPlaybackActionLabel(song: { fullPlaybackAvailable?: boolean; hasPreview?: boolean }, detail = false) {
  if (song.fullPlaybackAvailable === true) return '完整播放'
  return song.hasPreview ? (detail ? '播放试听' : '试听') : (detail ? '播放歌曲' : '播放')
}

export function requireRequestedMusicPlayback(song: { fullPlaybackAvailable?: boolean }, response: EasMusicPlaybackResponse) {
  if (song.fullPlaybackAvailable === true && response.isFullPlayback !== true) {
    throw new Error('完整音频暂时不可用，请刷新后重试')
  }
}

export type EasMusicAudioSource = {
  uri: string
  headers?: Record<string, string>
}

export function resolveEasMusicAudioSource(input: {
  response: EasMusicPlaybackResponse
  apiBaseUrl: string | null
  accessToken: string | null
  songId: string
}): EasMusicAudioSource | null {
  const { response, apiBaseUrl, accessToken, songId } = input
  if (!response.ok || typeof response.isFullPlayback !== 'boolean' || typeof response.url !== 'string' || !response.url) return null

  if (!response.isFullPlayback) {
    try {
      const url = new URL(response.url, apiBaseUrl || undefined)
      if (url.protocol !== 'https:' || url.username || url.password || url.hash) return null
      return { uri: url.toString() }
    } catch { return null }
  }
  if (!apiBaseUrl || !accessToken) return null

  try {
    const base = new URL(apiBaseUrl)
    if (base.protocol !== 'https:' || base.username || base.password) return null
    const apiOrigin = base.origin
    const audioUrl = new URL(response.url, `${apiOrigin}/`)
    const expectedPath = `/api/music/songs/${encodeURIComponent(songId)}/playback/audio`
    if (audioUrl.origin !== apiOrigin || audioUrl.pathname !== expectedPath || audioUrl.search || audioUrl.hash) return null
    return { uri: audioUrl.toString(), headers: { Authorization: `Bearer ${accessToken}` } }
  } catch {
    return null
  }
}
