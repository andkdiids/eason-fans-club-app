import type { ListeningEvent, LocalMusicTrack } from './native'
export type LocalMusicSort = 'title' | 'artist' | 'album' | 'importedAt' | 'lastPlayedAt'
export function filterLocalMusic(library: LocalMusicTrack[], query: string, sort: LocalMusicSort) {
  const term = query.trim().toLocaleLowerCase()
  return library.filter(track => !term || [track.title, track.artist, track.album || ''].some(value => value.toLocaleLowerCase().includes(term)))
    .sort((a, b) => sort === 'importedAt' || sort === 'lastPlayedAt'
      ? Number(b[sort] || 0) - Number(a[sort] || 0) || a.id.localeCompare(b.id)
      : (a[sort] || '').localeCompare(b[sort] || '', 'zh-CN') || a.id.localeCompare(b.id))
}
export function formatMusicTime(seconds: number) {
  const value = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  return value >= 3600 ? `${Math.floor(value / 3600)}:${String(Math.floor(value / 60) % 60).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
    : `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`
}
/** Wire allowlist: local library metadata and native owner/path fields never cross this boundary. */
export function listeningUpload(events: ListeningEvent[]) {
  return events.slice(0, 30).map(({ eventId, source, seconds, startedAt, endedAt }) => ({ eventId, source, seconds, startedAt, endedAt }))
}

export function musicPlaybackError(code: string | null | undefined) {
  if (!code) return null
  if (/401|AUTH|TOKEN/i.test(code)) return '播放登录已失效，请联网重新登录后重试。'
  if (/403|FORBIDDEN/i.test(code)) return '当前账号没有该音频的播放权限。'
  if (/404|NOT_FOUND|PERMISSION|SECURITY|LOCAL.*URI|FILE/i.test(code)) return '本地文件或音频地址已不可用，请重新选择文件授权，或联网重试。'
  if (/DECODE|FORMAT|UNSUPPORTED/i.test(code)) return '设备无法解码此音频格式，请选择兼容的音乐文件。'
  if (/STATS_STORAGE/i.test(code)) return '本机听歌记录暂时无法保存，请检查可用存储空间。'
  if (/NETWORK|HTTP|IO_|PLAYBACK_ERROR/i.test(code)) return '音频加载失败，请检查网络或文件授权后重试。'
  return '播放未完成，请重试或重新选择音乐文件。'
}
