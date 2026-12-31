import assert from 'node:assert/strict'
import test from 'node:test'
import { musicPlaybackActionLabel, requireRequestedMusicPlayback, resolveEasMusicAudioSource } from '../src/features/easmusic/playback-source'

const apiBaseUrl = 'https://ecfc.fans'

test('only the private capability selects the full action, and an unavailable full source cannot silently become preview', () => {
  assert.equal(musicPlaybackActionLabel({hasPreview: true}, true), '播放试听')
  assert.equal(musicPlaybackActionLabel({fullPlaybackAvailable: true, hasPreview: true}, true), '完整播放')
  assert.equal(musicPlaybackActionLabel({fullPlaybackAvailable: false, hasPreview: true}), '试听')
  const preview = {ok:true,url:'https://media.ecfc.fans/previews/fixture.mp3',isFullPlayback:false}
  assert.doesNotThrow(()=>requireRequestedMusicPlayback({fullPlaybackAvailable:false},preview))
  assert.throws(()=>requireRequestedMusicPlayback({fullPlaybackAvailable:true},preview), /完整音频暂时不可用/)
  assert.doesNotThrow(()=>requireRequestedMusicPlayback({fullPlaybackAvailable:true},{...preview,isFullPlayback:true}))
})

test('public preview URLs stay direct and never receive account credentials', () => {
  assert.deepEqual(resolveEasMusicAudioSource({
    response: { ok: true, url: 'https://media.ecfc.fans/previews/song.mp3', isFullPlayback: false },
    apiBaseUrl,
    accessToken: 'not-used-for-public-preview',
    songId: 'song-1',
  }), { uri: 'https://media.ecfc.fans/previews/song.mp3' })
})

test('authorized full playback uses only the same-origin protected endpoint and bearer header', () => {
  assert.deepEqual(resolveEasMusicAudioSource({
    response: { ok: true, url: '/api/music/songs/song-1/playback/audio', isFullPlayback: true },
    apiBaseUrl,
    accessToken: 'active-account-token',
    songId: 'song-1',
  }), {
    uri: 'https://ecfc.fans/api/music/songs/song-1/playback/audio',
    headers: { Authorization: 'Bearer active-account-token' },
  })
})

test('full playback rejects absent credentials, foreign origins, altered paths, query strings and invalid responses', () => {
  const base = { apiBaseUrl, accessToken: 'active-token', songId: 'song-1' }
  assert.equal(resolveEasMusicAudioSource({ ...base, accessToken: null, response: { ok: true, url: '/api/music/songs/song-1/playback/audio', isFullPlayback: true } }), null)
  for (const url of [
    'https://media.ecfc.fans/private.mp3',
    '/api/music/songs/song-2/playback/audio',
    '/api/music/songs/song-1/playback/audio?token=leak',
    '/api/music/songs/song-1/playback/audio#fragment',
  ]) assert.equal(resolveEasMusicAudioSource({ ...base, response: { ok: true, url, isFullPlayback: true } }), null)
  assert.equal(resolveEasMusicAudioSource({ ...base, response: { ok: false, url: '/api/music/songs/song-1/playback/audio', isFullPlayback: true } }), null)
})
