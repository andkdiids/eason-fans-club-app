import { requireOptionalNativeModule } from 'expo'
import { Platform } from 'react-native'

export type MusicSource = 'ONLINE' | 'LOCAL'
export type NativeMusicTrack = { id: string; source: MusicSource; uri: string; title: string; artist: string; album?: string; artwork?: string | null; headers?: Record<string, string>; maxDuration?: number }
export type LocalMusicTrack = NativeMusicTrack & { source: 'LOCAL'; duration: number; trackNumber?: string | number | null; importedAt: number; lastPlayedAt?: number | null }
export type MusicNativeState = { ownerId?: string | null; trackId: string | null; source?: MusicSource; index: number; playing: boolean; buffering: boolean; position: number; duration: number; error: string | null; repeatMode: string; shuffle: boolean; queue: NativeMusicTrack[]; rejectedEventCount?: number; importProgress?: { completed: number; total: number; errors?: string[] } }
export type ListeningEvent = { eventId: string; source: MusicSource; seconds: number; startedAt: string; endedAt: string }
export type ListeningStats = { todaySeconds: number; totalSeconds: number; onlineSeconds: number; localSeconds: number }
export type MusicNativeModule = {
  setIdentity(ownerId: string | null): Promise<unknown>
  playQueue(tracks: NativeMusicTrack[], index: number, expectedOwnerId: string | null): Promise<unknown>
  updateQueue(tracks: NativeMusicTrack[], index: number, expectedOwnerId: string | null): Promise<unknown>
  command(command: { name: string; value?: number | boolean | string }, expectedOwnerId: string | null): Promise<unknown>
  getState(): Promise<MusicNativeState>
  getLibrary(): Promise<LocalMusicTrack[]>
  importAudio(): Promise<{ imported: number; skipped: number; failed: number; errors: { error: string }[] }>
  removeLocal(id: string): Promise<unknown>
  getPendingEvents(ownerId: string): Promise<ListeningEvent[]>
  ackEvents(ownerId: string, ids: string[]): Promise<unknown>
  rejectEvents(ownerId: string, ids: string[]): Promise<unknown>
}
export const musicNative = Platform.OS === 'android' ? requireOptionalNativeModule<MusicNativeModule>('EcfcMusic') : null
export function requireMusicNative() {
  if (!musicNative) throw new Error('请安装支持 EasMUSIC 媒体服务的最新正式版本。')
  return musicNative
}
