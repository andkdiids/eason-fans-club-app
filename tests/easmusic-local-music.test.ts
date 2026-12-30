import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { filterLocalMusic, formatMusicTime, listeningUpload } from '../src/features/easmusic/music-library'
import { resolveEasMusicAudioSource } from '../src/features/easmusic/playback-source'
import type { LocalMusicTrack } from '../src/features/easmusic/native'

const songs: LocalMusicTrack[] = [
  { id: 'b', source: 'LOCAL', uri: 'content://qa/b', title: 'B', artist: '陈奕迅', album: 'Album B', duration: 92, importedAt: 2, lastPlayedAt: 1 },
  { id: 'a', source: 'LOCAL', uri: 'content://qa/a', title: 'A', artist: '未知歌手', album: 'Album A', duration: 201, importedAt: 1, lastPlayedAt: 3 },
]
test('local library search/sorts use only device data and never mutate the original library', () => {
  assert.deepEqual(filterLocalMusic(songs, '', 'title').map(s => s.id), ['a', 'b'])
  assert.deepEqual(filterLocalMusic(songs, '', 'importedAt').map(s => s.id), ['b', 'a'])
  assert.deepEqual(filterLocalMusic(songs, '', 'lastPlayedAt').map(s => s.id), ['a', 'b'])
  assert.deepEqual(filterLocalMusic(songs, 'album a', 'album').map(s => s.id), ['a'])
  assert.deepEqual(filterLocalMusic(songs, '陈奕迅', 'artist').map(s => s.id), ['b'])
  assert.deepEqual(filterLocalMusic(songs, 'missing', 'title'), [])
  assert.equal(songs[0].id, 'b')
  assert.equal(formatMusicTime(3661), '1:01:01')
  assert.equal(formatMusicTime(Number.NaN), '0:00')
})
test('listening upload is a strict metadata-free allowlist even if native storage contains other fields', () => {
  const event = { eventId: 'event-1', source: 'LOCAL' as const, seconds: 12, startedAt: '2026-11-17T01:00:00Z', endedAt: '2026-11-17T01:00:12Z', ownerId: 'old-owner', title: 'private title', uri: 'content://private/path', artwork: '/private/cover', hash: 'private-fingerprint', songId: 'online-id' }
  assert.deepEqual(listeningUpload([event]), [{ eventId: event.eventId, source: 'LOCAL', seconds: 12, startedAt: event.startedAt, endedAt: event.endedAt }])
  assert.equal(listeningUpload(Array.from({ length: 40 }, () => event)).length, 30)
  assert.doesNotMatch(JSON.stringify(listeningUpload([event])), /private|old-owner|online-id/)
})
test('relative HTTPS public previews resolve without credentials; unsafe schemes and URI credentials are rejected', () => {
  const base = { apiBaseUrl: 'https://ecfc.fans', accessToken: 'secret', songId: 'id' }
  assert.deepEqual(resolveEasMusicAudioSource({ ...base, response: { ok: true, url: '/media/preview.mp3', isFullPlayback: false } }), { uri: 'https://ecfc.fans/media/preview.mp3' })
  for (const url of ['http://ecfc.fans/x', 'file:///private/x', 'content://private/file', 'https://user:pass@ecfc.fans/x', 'https://ecfc.fans/x#fragment']) assert.equal(resolveEasMusicAudioSource({ ...base, response: { ok: true, url, isFullPlayback: false } }), null)
})
test('Android player lifecycle is service-owned and account-bound; backgrounding never pauses EasMUSIC', () => {
  const provider = readFileSync('src/features/easmusic/EasMusicPlayer.tsx', 'utf8')
  assert.match(provider, /requireMusicNative\(\)\.playQueue/)
  assert.match(provider, /syncListeningQueue/)
  assert.match(provider, /identity !== ownerRef\.current/)
  assert.match(readFileSync('src/features/easmusic/listening-sync.ts', 'utf8'), /requested\.has\(id\)/)
  assert.doesNotMatch(provider, /state !== 'active'.*pause|shouldPlayInBackground: false|useAudioPlayer\(/)
  const screen = readFileSync('src/features/easmusic/MusicLibraryScreen.tsx', 'utf8')
  assert.match(screen, /本地歌曲暂无歌词/)
  assert.match(screen, /removeLocal\(song.id\)/)
  assert.match(screen, /onResponderRelease/)
  assert.match(screen, /minHeight: 48/)
  assert.doesNotMatch(screen, /upload|multipart|FormData|deleteAsync/)
})

test('Android system picker exposes exactly the MIME formats accepted by the local importer, including provider WAV aliases',()=>{
  const base='modules/ecfc-music/android/src/main/java/expo/modules/ecfcmusic/'
  const picker=readFileSync(base+'AudioPickerContract.kt','utf8')
  const importer=readFileSync(base+'MusicLibraryImporter.kt','utf8').split('private fun isAcceptedMime')[1].split('else -> false')[0]
  const accepted=(value:string)=>[...new Set([...value.matchAll(/"((?:audio\/[^"*]+)|application\/ogg)"/g)].map(m=>m[1]))].sort()
  assert.deepEqual(accepted(picker),accepted(importer))
  assert.ok(accepted(picker).includes('audio/x-wav'))
  assert.match(picker,/ACTION_OPEN_DOCUMENT/)
  assert.match(picker,/FLAG_GRANT_PERSISTABLE_URI_PERMISSION/)
})

test('foreground startup is acknowledged before decoder preparation, with a teardown fence for next play',()=>{
  const src=readFileSync('modules/ecfc-music/android/src/main/java/expo/modules/ecfcmusic/MusicPlaybackService.kt','utf8')
  const create=src.slice(src.indexOf('override fun onCreate()'),src.indexOf('private fun promoteStartingService()'))
  assert.ok(create.indexOf('promoteStartingService()')<create.indexOf('ExoPlayer.Builder'))
  assert.ok(create.indexOf('promoteStartingService()')<create.indexOf('pendingOperations.toList()'))
  assert.match(src,/ServiceCompat\.startForeground\(this, NOTIFICATION_ID, notification, ServiceInfo\.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK\)/)
  assert.match(src,/if \(instance != null \|\| startRequested \|\| pendingOperations\.isEmpty\(\)\) false/)
  assert.match(src,/if \(service != null && !service\.cleaned\) \{ service\.apply\(operation\)/)
  const stop=src.slice(src.indexOf('private fun stopAndRelease('),src.indexOf('private fun dataSourceFactory('))
  assert.doesNotMatch(stop,/instance = null/)
  assert.ok(stop.indexOf('removeSession(mediaSession)')<stop.indexOf('player.release()'))
  const destroy=src.slice(src.indexOf('override fun onDestroy()'),src.indexOf('private fun apply('))
  assert.ok(destroy.indexOf('super.onDestroy()')<destroy.indexOf('instance = null'))
  assert.ok(destroy.indexOf('instance = null')<destroy.indexOf('requestPendingStart(applicationContext)'))
  assert.match(src,/instance\?\.takeUnless \{ it\.cleaned \}\?\.snapshotInternal\(\)/)
})
