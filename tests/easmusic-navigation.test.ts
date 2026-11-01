import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const root = process.cwd()
const route = (file: string) => path.join(root, 'app', 'easmusic', file)

test('every EasMusic screen route used by the native navigation is registered', () => {
  const requiredRoutes = [
    'albums.tsx',
    'search.tsx',
    'live.tsx',
    'tour/[tourId].tsx',
    'tour/[tourId]/cities.tsx',
    'concert/[concertId].tsx',
    'song/[songId].tsx',
    'album/[albumId].tsx',
    'reviews.tsx',
    'review/[reviewId].tsx',
    'ratings.tsx',
    'my-ratings.tsx',
    'ranking.tsx',
    'comments/[target].tsx',
    'my-live.tsx',
    'contribute.tsx',
  ]

  for (const file of requiredRoutes) assert.equal(existsSync(route(file)), true, `missing EasMusic route: ${file}`)
})

test('the EasMusic review list entry resolves to the native editorial review screen', () => {
  const home = readFileSync(path.join(root, 'src/features/easmusic/screens.tsx'), 'utf8')
  const reviews = readFileSync(route('reviews.tsx'), 'utf8')

  assert.match(home, /router\.push\('\/easmusic\/reviews'/)
  assert.match(reviews, /EasMusicReviewsScreen/)
})
