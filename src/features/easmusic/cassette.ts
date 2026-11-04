import type { EasMusicCassetteSong, EasMusicSong } from '@/src/api/easmusic'

type CassetteCandidate = EasMusicSong & { previewDuration?: number }

export function selectCassetteSongs(
  songs: CassetteCandidate[],
  random: () => number = Math.random,
  limit = 8,
): EasMusicCassetteSong[] {
  const eligible = [...new Map(songs.filter((song): song is EasMusicCassetteSong => song.hasPreview === true && typeof song.previewDuration === 'number' && song.previewDuration > 0).map((song) => [song.id, song])).values()]
  for (let index = eligible.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    ;[eligible[index], eligible[swapIndex]] = [eligible[swapIndex], eligible[index]]
  }
  return eligible.slice(0, Math.max(0, limit))
}
