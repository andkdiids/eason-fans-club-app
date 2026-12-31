import assert from 'node:assert/strict'
import test from 'node:test'
import { refreshCassetteSongs, selectCassetteSongs, visibleCassetteSongs } from './cassette'
import type { EasMusicSong } from '@/src/api/easmusic'

const song = (id: string, hasPreview = true): EasMusicSong & { previewDuration?: number } => ({ id, title: id, artist: 'artist', coverUrl: null, hasPreview, ...(hasPreview ? { previewDuration: 30 } : {}) })

test('cassette sampler selects at most eight unique preview songs', () => {
  const songs = Array.from({ length: 12 }, (_, index) => song(String(index)))
  const sample = selectCassetteSongs(songs, () => 0)
  assert.equal(sample.length, 8)
  assert.equal(new Set(sample.map((item) => item.id)).size, 8)
  assert.ok(sample.every((item) => item.hasPreview))
})

test('cassette sampler filters unavailable previews and handles empty sources', () => {
  const sample = selectCassetteSongs([song('a', false), song('b')], () => 0)
  assert.deepEqual(sample.map((item) => item.id), ['b'])
  assert.deepEqual(selectCassetteSongs([]), [])
})

test('the shelf shows at most two real songs in one row and refresh prioritizes different visible songs', () => {
 const songs = Array.from({length:8},(_,i)=>song(String(i)))
 const prior=selectCassetteSongs(songs,()=>0)
 assert.equal(visibleCassetteSongs(prior).length,2)
 assert.deepEqual(visibleCassetteSongs([song('a')]).map(item=>item.id),['a'])
 assert.deepEqual(visibleCassetteSongs([]),[])
 const refreshed=refreshCassetteSongs(songs,prior,()=>0)
 assert.equal(refreshed.length,8)
 assert.equal(new Set(refreshed.map(item=>item.id)).size,8)
 assert.ok(visibleCassetteSongs(refreshed).every(item=>!visibleCassetteSongs(prior).some(old=>old.id===item.id)))
})
