import { appendNativeMultipartFile } from '@/src/lib/native-multipart'
import { apiClient } from '@/src/api/client'

export type EasMusicAlbum = {
  id: string; name: string; artist: string; releaseYear: number; coverUrl: string | null
  description?: string | null; story?: string | null; language?: string | null; era?: string | null
  albumType?: string | null; releaseDate?: string | null; company?: string | null; songCount?: number
  liked?: boolean; likeCount?: number; isFeatured?: boolean
}

export type EasMusicSong = {
  id: string; title: string; artist: string; trackNumber?: number | null; releaseYear?: number | null
  duration?: number | null; coverUrl: string | null; composer?: string | null; lyricist?: string | null
  arranger?: string | null; producer?: string | null; story?: string | null; lyrics?: string | null
  language?: string | null; tags?: string[] | null; era?: string | null; description?: string | null
  hasPreview?: boolean; fullPlaybackAvailable?: boolean; playbackMode?: 'FULL' | 'PREVIEW'; liked?: boolean; likeCount?: number; album?: Pick<EasMusicAlbum, 'id' | 'name' | 'artist' | 'releaseYear' | 'coverUrl'>
}

export type EasMusicReview = {
  id: string; title: string; coverUrl: string | null; content?: string; images?: string[]
  likeCount: number; favoriteCount: number; publishedAt: string
  album: { id: string; name: string; releaseYear: number; coverUrl: string | null; songCount?: number }
  author?: { uid: number; nickname: string }; liked?: boolean; favorited?: boolean
}

export type EasMusicTour = { id: string; name: string; subtitle?: string | null; description?: string | null; posterUrl: string | null; startDate?: string; endDate?: string; category?: string; concertCount?: number; cityCount?: number }
export type EasMusicConcert = { id: string; title: string; concertDate: string; city: string; venue?: string | null; posterUrl?: string | null; resolvedPosterUrl?: string | null; tour?: { id: string; name: string; posterUrl?: string | null } | null; songCount?: number }
export type EasMusicSearchResult = { albums: EasMusicAlbum[]; songs: EasMusicSong[]; tours: EasMusicTour[]; concerts: (EasMusicConcert & { tour: { id: string; name: string } })[] }
export type EasMusicRatingItem = { id: string; target: 'song' | 'album'; title: string; artist?: string | null; albumId?: string | null; albumName?: string | null; releaseYear: number; languageLabel: string; coverUrl: string | null; fallbackCoverUrl: string | null; averageScore: number; ratingCount: number; reviewCount: number }
export type EasMusicRatingReview = { id: string; content: string; score: number; likeCount: number; liked: boolean; isOwn: boolean; createdAt: string; user: { id: string; uid: number; name: string; avatarUrl: string | null; level: number } }
export type EasMusicRatingDetail = { target: 'song' | 'album'; stats: { ratingCount: number; ratingScoreTotal: number; averageScore: number; reviewCount: number }; myRating: { id: string; score: number; createdAt: string } | null; myReview: { id: string; content: string; likeCount: number; createdAt: string } | null; reviews: EasMusicRatingReview[]; song?: EasMusicSong; album?: EasMusicAlbum & { songs?: EasMusicSong[] } }
export type EasMusicLiveRecord = { id: string; concertId: string; isPublic?: boolean; seatInfo?: string | null; mood?: string | null; note?: string | null; createdAt?: string; updatedAt?: string; concert?: EasMusicConcert & { status?: string; setlistCount?: number } }
export type EasMusicRankingItem = { id: string; targetId: string; position: number; note: string | null; title: string; artist?: string | null; albumName?: string | null; releaseYear: number; languageLabel: string; coverUrl: string | null; fallbackCoverUrl: string | null; publicCommentCount: number }
export type EasMusicRanking = { id: string | null; type: 'song' | 'album'; revision: number; limit: number; items: EasMusicRankingItem[] }
export type EasMusicRankingOption = { id: string; title: string; artist?: string | null; albumName?: string | null; releaseYear: number; languageLabel: string; coverUrl: string | null; fallbackCoverUrl: string | null }
export type EasMusicPublicComment = { id: string; content: string; createdAt: string; author: { id: string; uid: number; name: string; avatarUrl: string | null; level: number } }
export type EasMusicCassetteSong = EasMusicSong & { previewDuration: number; hasPreview: true }
export type EasMusicContributionType = 'SHOW' | 'SETLIST' | 'ENCORE'
export type EasMusicContributionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'
export type EasMusicContribution = {
  id: string; type: EasMusicContributionType; status: EasMusicContributionStatus; targetShowId: string | null
  payload: Record<string, unknown>; createdAt: string; updatedAt: string; reviewNote: string | null
  targetShow: { id: string; city: string; concertDate: string; venue: string | null; MusicTour: { name: string } } | null
}
export type EasMusicContributionTour = { id: string; name: string; category: string | null; categoryId: string | null; startDate: string | null; endDate: string | null }
export type EasMusicContributionConcert = { id: string; title: string | null; concertDate: string; city: string; venue: string | null; MusicTour: { id: string; name: string; category: string | null } }
export type EasMusicLivePhoto = { id: string; category: 'TICKET' | 'LIVE'; imageUrl: string; width: number; height: number; sortOrder: number; watermarked: boolean }

const query = (values: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== '') params.set(key, String(value))
  const result = params.toString()
  return result ? `?${result}` : ''
}

export const easMusicApi = {
  albums: (page = 1, featured = false) => apiClient.get<{ albums: EasMusicAlbum[]; page: number; total: number; totalPages: number }>(`/api/music/albums${query({ page, pageSize: 24, featured: featured ? 1 : undefined })}`),
  album: (id: string) => apiClient.get<{ album: EasMusicAlbum & { songs: EasMusicSong[] } }>(`/api/music/albums/${encodeURIComponent(id)}`, {authenticated: Boolean(apiClient.getAccessToken())}),
  song: (id: string) => apiClient.get<{ song: EasMusicSong }>(`/api/music/songs/${encodeURIComponent(id)}`, {authenticated: Boolean(apiClient.getAccessToken())}),
  search: (q: string) => apiClient.get<EasMusicSearchResult>(`/api/music/search${query({ q })}`),
  home: () => Promise.all([
    apiClient.get<{ albums: EasMusicAlbum[] }>('/api/music/albums?page=1&pageSize=8&featured=1'),
    apiClient.get<{ reviews: EasMusicReview[] }>('/api/music/reviews?page=1&pageSize=6'),
    apiClient.get<{ tours: EasMusicTour[]; concerts: EasMusicConcert[] }>('/api/music/live'),
    apiClient.get<{ songs: EasMusicCassetteSong[] }>('/api/music/cassette'),
  ]).then(([albums, reviews, live, cassette]) => ({ albums: albums.albums, reviews: reviews.reviews, tours: live.tours, concerts: live.concerts, cassette: cassette.songs })),
  cassetteSongs: () => apiClient.get<{ songs: EasMusicCassetteSong[] }>('/api/music/cassette'),
  playback: (songId: string) => apiClient.get<{ ok: true; url: string; isFullPlayback: boolean }>(`/api/music/songs/${encodeURIComponent(songId)}/playback?preview=1`),
  songLike: (id: string, liked: boolean) => apiClient.request<{ liked: boolean; likeCount: number }>(`/api/music/songs/${encodeURIComponent(id)}/like`, { method: liked ? 'POST' : 'DELETE', authenticated: true }),
  albumLike: (id: string, liked: boolean) => apiClient.request<{ liked: boolean; likeCount: number }>(`/api/music/albums/${encodeURIComponent(id)}/like`, { method: liked ? 'POST' : 'DELETE', authenticated: true }),
  ratingRanking: (target: 'song' | 'album', page = 1, q = '') => apiClient.get<{ items: EasMusicRatingItem[]; page: number; total: number; hasMore: boolean }>(`/api/ratings/${target === 'song' ? 'songs' : 'albums'}${query({ page, pageSize: 30, q })}`),
  songRating: (id: string) => apiClient.get<EasMusicRatingDetail>(`/api/ratings/songs/${encodeURIComponent(id)}`),
  albumRating: (id: string) => apiClient.get<EasMusicRatingDetail>(`/api/ratings/albums/${encodeURIComponent(id)}`),
  rate: (target: 'song' | 'album', id: string, score: number, content?: string) => apiClient.post<{ rating: { id: string; score: number }; review: { id: string; content: string } | null }>(`/api/ratings/${target === 'song' ? 'songs' : 'albums'}/${encodeURIComponent(id)}`, { score, content }, { authenticated: true }),
  myRatings: (target?: 'song' | 'album', page = 1) => apiClient.get<{ items: { id: string; targetId: string; target: 'song' | 'album'; title: string; albumName: string | null; releaseYear: number; languageLabel: string; score: number; createdAt: string; review: { id: string; content: string } | null }[]; total: number; page: number }>(`/api/ratings/me${query({ target, page })}`, { authenticated: true }),
  ratingReview: (target: 'song' | 'album', targetId: string, content: string) => apiClient.post<{ review: { id: string; content: string } }>('/api/ratings/reviews', { target, targetId, content }, { authenticated: true }),
  deleteRatingReview: (reviewId: string) => apiClient.delete<{ ok: boolean }>(`/api/ratings/reviews/${encodeURIComponent(reviewId)}`, { authenticated: true }),
  likeRatingReview: (reviewId: string) => apiClient.post<{ liked: boolean; likeCount: number }>(`/api/ratings/reviews/${encodeURIComponent(reviewId)}/like`, undefined, { authenticated: true }),
  editorialReviews: (page = 1) => apiClient.get<{ reviews: EasMusicReview[]; page: number; totalPages: number }>(`/api/music/reviews${query({ page, pageSize: 20 })}`),
  editorialReview: (id: string) => apiClient.get<{ review: EasMusicReview }>(`/api/music/reviews/${encodeURIComponent(id)}`),
  editorialInteraction: (id: string, action: 'like' | 'favorite') => apiClient.post<{ liked: boolean; favorited: boolean; likeCount: number; favoriteCount: number }>(`/api/music/reviews/${encodeURIComponent(id)}/interactions`, { action }, { authenticated: true }),
  publicComments: (target: 'song' | 'album', targetId: string, page = 1, sort: 'latest' | 'hot' = 'latest') => apiClient.get<{ items: EasMusicPublicComment[]; page: number; pageSize: number; total: number; hasMore: boolean }>(`/api/ratings/public-comments${query({ type: target, targetId, page, sort })}`),
  personalRanking: (target: 'song' | 'album') => apiClient.get<EasMusicRanking>(`/api/ratings/personal-ranking${query({ type: target })}`, { authenticated: true }),
  rankingOptions: (target: 'song' | 'album', q = '', page = 1) => apiClient.get<{ items: EasMusicRankingOption[]; page: number; total: number; hasMore?: boolean }>(`/api/ratings/personal-ranking/options${query({ type: target, q, page })}`, { authenticated: true }),
  addRankingItem: (target: 'song' | 'album', targetId: string) => apiClient.post<EasMusicRanking>(`/api/ratings/personal-ranking/items`, { type: target, targetId }, { authenticated: true }),
  removeRankingItem: (itemId: string) => apiClient.delete<{ ok: boolean }>(`/api/ratings/personal-ranking/items/${encodeURIComponent(itemId)}`, { authenticated: true }),
  updateRankingNote: (itemId: string, note: string | null) => apiClient.request<EasMusicRanking>(`/api/ratings/personal-ranking/items/${encodeURIComponent(itemId)}`, { method: 'PATCH', body: { note }, authenticated: true }),
  reorderRanking: (ranking: EasMusicRanking, items: EasMusicRankingItem[]) => apiClient.request<EasMusicRanking>('/api/ratings/personal-ranking/order', { method: 'PATCH', body: { type: ranking.type, revision: ranking.revision, items: items.map(({ id }) => ({ id })) }, authenticated: true }),
  liveCategories: () => apiClient.get<{ categories: { slug: string; name: string; sortOrder: number }[] }>('/api/music/live/categories'),
  live: () => apiClient.get<{ tours: EasMusicTour[]; concerts: EasMusicConcert[] }>('/api/music/live'),
  tour: (id: string, filters: { city?: string } = {}) => apiClient.get<{ tour: EasMusicTour; concerts: (EasMusicConcert & { startTime?: string | null; endTime?: string | null; sessionNumber?: number | null; hasHighlights?: boolean })[] }>(`/api/music/live/tours/${encodeURIComponent(id)}${query(filters)}`),
  tourCities: (id: string) => apiClient.get<{ tour: EasMusicTour; cities: { city: string; count: number; posterUrl: string | null; resolvedPosterUrl: string | null; firstDate: string; lastDate: string }[] }>(`/api/music/live/tours/${encodeURIComponent(id)}?mode=cities`),
  concert: (id: string) => apiClient.get<{ concert: EasMusicConcert & { description?: string; setlist: { id: string; displayName: string; section?: string | null; position: number; note?: string | null; song?: { id: string; title: string; album?: string } | null }[]; highlights: { id: string; title: string; content: string }[] } }>(`/api/music/live/concerts/${encodeURIComponent(id)}`),
  attendance: (concertId: string) => apiClient.get<{ attendance: EasMusicLiveRecord | null }>(`/api/music/live/concerts/${encodeURIComponent(concertId)}/attendance`, { authenticated: true }),
  saveAttendance: (concertId: string, body: { seatInfo?: string; mood?: string; note?: string; isPublic: boolean }, updatedAt?: string) => apiClient.request<{ attendance: EasMusicLiveRecord }>(`/api/music/live/concerts/${encodeURIComponent(concertId)}/attendance`, { method: updatedAt ? 'PATCH' : 'POST', body: updatedAt ? { ...body, updatedAt } : body, authenticated: true }),
  removeAttendance: (concertId: string) => apiClient.request<{ ok: boolean }>(`/api/music/live/concerts/${encodeURIComponent(concertId)}/attendance`, { method: 'DELETE', authenticated: true }),
  myLive: () => apiClient.get<{ summary?: Record<string, unknown>; records?: EasMusicLiveRecord[]; items?: EasMusicLiveRecord[] }>('/api/music/live/me', { authenticated: true }),
  myConcerts: (page = 1) => apiClient.get<{ records: EasMusicLiveRecord[]; total: number }>(`/api/music/live/me/concerts${query({ page, pageSize: 20 })}`, { authenticated: true }),
  mySongs: (page = 1) => apiClient.get<{ songs: { id: string; title: string; listenCount: number; concertCount: number; latest?: { date: string } }[]; total: number }>(`/api/music/live/me/songs${query({ page })}`, { authenticated: true }),
  contributionOptions: (kind: 'tours' | 'concerts', tourId?: string) => apiClient.get<{ tours?: EasMusicContributionTour[]; concerts?: EasMusicContributionConcert[] }>(`/api/music/concerts/options${query({ kind: kind === 'tours' ? kind : undefined, tourId })}`),
  contributions: (status?: EasMusicContributionStatus) => apiClient.get<{ contributions: EasMusicContribution[] }>(`/api/music/concerts/contributions${query({ status })}`, { authenticated: true }),
  contribution: (id: string) => apiClient.get<{ contribution: EasMusicContribution }>(`/api/music/concerts/contributions/${encodeURIComponent(id)}`, { authenticated: true }),
  createContribution: (type: EasMusicContributionType, payload: Record<string, unknown>, confirmDuplicate = false) => apiClient.post<{ contribution: EasMusicContribution }>('/api/music/concerts/contributions', { type, payload, confirmDuplicate }, { authenticated: true }),
  updateContribution: (id: string, payload: Record<string, unknown>, confirmDuplicate = false) => apiClient.patch<{ contribution: EasMusicContribution }>(`/api/music/concerts/contributions/${encodeURIComponent(id)}`, { payload, confirmDuplicate }, { authenticated: true }),
  withdrawContribution: (id: string) => apiClient.delete<{ ok: boolean }>(`/api/music/concerts/contributions/${encodeURIComponent(id)}`, { authenticated: true }),
  livePhotos: (attendanceId: string) => apiClient.get<{ attendanceId: string; photos: EasMusicLivePhoto[] }>(`/api/music/live/attendance/${encodeURIComponent(attendanceId)}/photos`, { authenticated: true }),
  uploadLivePhotos: (attendanceId: string, category: 'TICKET' | 'LIVE', watermark: boolean, images: { uri: string; name: string; type: string }[]) => {
    const body = new FormData()
    body.append('category', category)
    body.append('watermark', watermark ? 'true' : 'false')
    for (const image of images) appendNativeMultipartFile(body, 'files', image.uri, image.name, image.type)
    return apiClient.post<{ attendanceId: string; addedCount: number; photos: EasMusicLivePhoto[] }>(`/api/music/live/attendance/${encodeURIComponent(attendanceId)}/photos`, body, { authenticated: true })
  },
  reorderLivePhoto: (attendanceId: string, photoId: string, direction: 'previous' | 'next') => apiClient.patch<{ attendanceId: string; photos: EasMusicLivePhoto[] }>(`/api/music/live/attendance/${encodeURIComponent(attendanceId)}/photos/${encodeURIComponent(photoId)}`, { direction }, { authenticated: true }),
  deleteLivePhoto: (attendanceId: string, photoId: string) => apiClient.delete<{ ok: boolean; photoId: string }>(`/api/music/live/attendance/${encodeURIComponent(attendanceId)}/photos/${encodeURIComponent(photoId)}`, { authenticated: true }),
}
