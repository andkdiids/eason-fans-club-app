export type EasMusicPlaybackResponse = {
  ok: boolean
  url: string
  isFullPlayback: boolean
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
