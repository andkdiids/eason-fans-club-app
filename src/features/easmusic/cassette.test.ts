import assert from 'node:assert/strict'
import test from 'node:test'
import { selectCassetteSongs } from './cassette'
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
