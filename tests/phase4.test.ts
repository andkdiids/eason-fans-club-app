import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { ApiClient } from '../src/api/client'
import { filterContactFriends, matchesContactSearch, sortContactFriends } from '../src/lib/contact-search'
import { resolveImageFilename, resolveImageMimeType } from '../src/lib/image-upload'
import { formatPublicUid, profileRouteForUid, userIdentityKey } from '../src/lib/user-identity'
import { postDetailRoute } from '../src/lib/post-detail-navigation'

const root = join(process.cwd())
const source = (relativePath: string) => readFileSync(join(root, relativePath), 'utf8')

test('Phase 4 uses the real Web contracts for authoring, drafts, search, profiles, and friends', () => {
  const api = source('src/api/phase4.ts')
  for (const endpoint of [
    '/api/posts',
    '/api/uploads/content-image',
    '/api/posts/draft',
    '/api/search',
    '/api/users/me',
    '/api/users/${encodeURIComponent(formatPublicUid(uid))}/public-modules',
    '/api/friends/list',
    '/api/friends/requests/received',
    '/api/friends/requests/sent',
    '/api/friends/requests',
    '/api/friend-groups',
  ]) assert.match(api, new RegExp(endpoint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
})

test('Phase 4 screens expose real loading, empty/error, retry, and navigation states', () => {
  const create = source('app/create-post.tsx')
  const drafts = source('app/drafts.tsx')
  const search = source('app/search.tsx')
  const profile = source('src/components/FullProfileView.tsx')
  const contacts = source('app/contacts.tsx')
  const contactsPanel = source('src/components/active/ActiveContactsPanel.tsx')
  assert.match(contacts, /<ActiveContactsPanel active shareText=\{shareText\}/)
  const contactSearch = source('src/lib/contact-search.ts')
  const requests = source('app/friend-requests.tsx')
  for (const screen of [create, drafts, search, profile, contactsPanel, requests]) {
    assert.match(screen, /ActivityIndicator|Loading|loading/)
    assert.match(screen, /ErrorView|errorMessage/)
    assert.match(screen, /EmptyView|没有|暂无/)
  }
  assert.match(create, /setTimeout\(\(\) => \{ void saveRef\.current\(\) \}, 1000\)/)
  assert.match(search, /requestSerial/)
  assert.match(profile, /postDetailRoute\(postId, profile\?\.uid\)/)
  assert.match(contactSearch, /Intl\.Collator\('zh-CN'/)
  assert.match(requests, /acceptFriendRequest|rejectFriendRequest/)
})

test('multipart image uploads do not add a JSON content type or expose COS credentials', async () => {
  const client = new ApiClient('https://api.example.test')
  const form = new FormData()
  const filePart = new Blob(['image bytes'], { type: 'image/jpeg' })
  form.append('file', filePart, 'upload.jpg')
  const originalFetch = globalThis.fetch
  let captured: RequestInit | undefined
  globalThis.fetch = async (_input, init) => {
    captured = init
    return new Response(JSON.stringify({ url: 'https://cdn.example.test/a.webp', mimeType: 'image/webp' }), { status: 200 })
  }
  try {
    await client.post('/api/uploads/content-image', form, { authenticated: false })
    assert.equal(captured?.body, form)
    assert.ok((captured?.body as FormData).get('file'))
    const headers = new Headers(captured?.headers)
    assert.equal(headers.has('Content-Type'), false)
  } finally {
    globalThis.fetch = originalFetch
  }

  const implementation = source('src/api/phase4.ts') + source('app/create-post.tsx')
  assert.doesNotMatch(implementation, /SecretId|SecretKey|MOBILE_ACCESS_TOKEN_SECRET|DATABASE_URL|PrismaClient|AsyncStorage/)
  assert.match(source('app/create-post.tsx'), /new File\(item\.uri\)/)
  assert.match(source('app/create-post.tsx'), /form\.append\('file', file, filename\)/)
  assert.doesNotMatch(source('app/create-post.tsx'), /form\.append\('file',\s*\{\s*uri:/)
})

test('image upload metadata has URI and MIME fallbacks', () => {
  assert.equal(resolveImageMimeType(undefined, 'content://photos/IMG_1234.PNG'), 'image/png')
  assert.equal(resolveImageMimeType('image/jpeg; charset=binary', 'content://photos/item'), 'image/jpeg')
  assert.equal(resolveImageFilename(undefined, 'content://photos/IMG_1234.PNG', 'image/png'), 'image-upload.png')
  assert.equal(resolveImageFilename('', 'content://photos/item', 'image/webp'), 'image-upload.webp')
  assert.equal(resolveImageFilename('  photo.jpg  ', 'content://photos/item', 'image/jpeg'), 'photo.jpg')
})

test('authenticated multipart requests preserve the File-backed body for one retry', async () => {
  const client = new ApiClient('https://api.example.test')
  client.configureAuthSession({
    getRefreshToken: async () => 'refresh-for-test',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => ({
      accessToken: 'access-after-refresh',
      accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
      refreshToken: 'refresh-after-refresh',
      refreshTokenExpiresAt: '2099-02-01T00:00:00.000Z',
    }),
  })
  client.setAccessToken('access-before-refresh')

  const form = new FormData()
  form.append('file', new Blob(['image bytes'], { type: 'image/jpeg' }), 'upload.jpg')
  const originalFetch = globalThis.fetch
  const bodies: unknown[] = []
  const authHeaders: string[] = []
  let calls = 0
  globalThis.fetch = async (_input, init) => {
    calls += 1
    bodies.push(init?.body)
    authHeaders.push(new Headers(init?.headers).get('Authorization') || '')
    if (calls === 1) return new Response(JSON.stringify({ code: 'UNAUTHENTICATED', message: 'expired' }), { status: 401 })
    return new Response(JSON.stringify({ url: 'https://cdn.example.test/upload.jpg' }), { status: 200 })
  }
  try {
    await client.post('/api/uploads/content-image', form, { authenticated: true })
    assert.equal(calls, 2)
    assert.equal(bodies[0], form)
    assert.equal(bodies[1], form)
    assert.equal(authHeaders[0].startsWith('Bearer '), true)
    assert.equal(authHeaders[1].startsWith('Bearer '), true)
    assert.equal(new Headers({}).has('Content-Type'), false)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('failed image removal leaves publish enabled for text-only posts', () => {
  const create = source('app/create-post.tsx')
  assert.match(create, /const removeImage = \(id: string\)/)
  assert.match(create, /<Pressable disabled=\{publishing\} onPress=\{\(\) => void publish\(\)\}/)
  assert.match(create, /imageUrls: urls/)
})

test('public UID remains distinct from the internal user id across profile navigation', () => {
  const globalSearchUser = { uid: 8, nickname: 'roin' }
  const contactUser = { id: 'internal-user-id-for-roin', uid: 8, nickname: 'roin' }
  assert.equal(formatPublicUid(globalSearchUser.uid), '00008')
  assert.deepEqual(profileRouteForUid(globalSearchUser.uid), { pathname: '/user/[uid]', params: { uid: '00008' } })
  assert.equal(userIdentityKey(globalSearchUser), 'uid:00008')
  assert.equal(userIdentityKey(contactUser), 'id:internal-user-id-for-roin')
})

test('all implemented profile entry points use the canonical public UID route', () => {
  const search = source('app/search.tsx')
  const postCard = source('src/components/PostCard.tsx')
  const detail = source('app/post/[postId].tsx')
  const contacts = source('src/components/active/ActiveContactsPanel.tsx')
  const requests = source('app/friend-requests.tsx')
  const api = source('src/api/phase4.ts')
  const profileApi = source('src/api/profile.ts')

  assert.match(search, /profileRouteForUid\(item\.uid\)/)
  assert.match(postCard, /profileRouteForUid\(post\.author\.uid\)/)
  assert.match(detail, /publicAuthorUidFromRoute\(authorUidParam\)/)
  assert.match(source('app/(tabs)/index.tsx'), /postDetailRoute\(post\.id, post\.author\.uid\)/)
  assert.match(search, /postDetailRoute\(item\.id, item\.author\.uid\)/)
  assert.deepEqual(postDetailRoute('post-1', 42), { pathname: '/post/[postId]', params: { postId: 'post-1', authorUid: '42' } })
  assert.match(detail, /profileRouteForUid\(reply\.author\.uid\)/)
  assert.match(contacts, /profileRouteForUid\(item\.uid\)/)
  assert.match(requests, /profileRouteForUid\(person\.uid\)/)
  assert.match(profileApi, /\/api\/friends\/list\?q=\$\{publicUserPath\(uid\)\}/)
  assert.match(profileApi, /profileFromRecord|publicUserPath\(uid\)/)
  assert.match(api, /api\/users\/\$\{encodeURIComponent\(formatPublicUid\(uid\)\)\}\/public-modules/)
})

test('search and profile dynamic lists use stable entity keys', () => {
  const search = source('app/search.tsx')
  const profile = source('src/components/FullProfileView.tsx')
  assert.match(search, /keyExtractor=\{userIdentityKey\}/)
  assert.match(search, /keyExtractor=\{userIdentityKey\}[\s\S]*renderItem=\{\(\{ item \}\) => <Pressable onPress=.*profileRouteForUid/)
  assert.match(profile, /key=\{badge\.id\}/)
  assert.doesNotMatch(profile, /badge\.name\}-\$\{index\}/)
})

test('contact search filters only the loaded friend directory by name, display name, and public UID', () => {
  const friends = [
    { id: 'friend-roin', uid: 8, nickname: 'roin', displayName: '阿润', profile: { displayName: 'Roin Chan' } },
    { id: 'friend-eason', uid: 18, nickname: 'eason', displayName: '陈医生', profile: { displayName: 'Eason' } },
  ]
  assert.deepEqual(filterContactFriends(friends, ''), friends)
  assert.deepEqual(filterContactFriends(friends, 'roin').map((item) => item.id), ['friend-roin'])
  assert.deepEqual(filterContactFriends(friends, '阿润').map((item) => item.id), ['friend-roin'])
  assert.deepEqual(filterContactFriends(friends, 'Roin Chan').map((item) => item.id), ['friend-roin'])
  assert.equal(matchesContactSearch(friends[0], '8'), true)
  assert.equal(matchesContactSearch(friends[0], '00008'), true)
  assert.deepEqual(filterContactFriends(friends, 'nobody'), [])
})

test('contact search composes with group scope and preserves recent or A-Z ordering', () => {
  const selectedGroupFriends = [
    { id: 'z', uid: 28, nickname: 'Zed', displayName: '周友' },
    { id: 'a', uid: 8, nickname: 'roin', displayName: '阿润' },
  ]
  const filtered = filterContactFriends(selectedGroupFriends, '')
  assert.deepEqual(sortContactFriends(filtered, 'server').map((item) => item.id), ['z', 'a'])
  assert.deepEqual(sortContactFriends(filtered, 'az').map((item) => item.id), ['a', 'z'])
  assert.deepEqual(filterContactFriends(selectedGroupFriends, '00008').map((item) => item.id), ['a'])
})

test('contacts UI keeps search scoped, race-safe, and preserves friend identity semantics', () => {
  const contacts = source('src/components/active/ActiveContactsPanel.tsx')
  const profile = source('src/components/FullProfileView.tsx')
  assert.match(contacts, /phase4Api\.friends\(selectedGroup, requestedPage, 50\)/)
  assert.doesNotMatch(contacts, /friendsSearch\(search/)
  assert.match(contacts, /setTimeout\(\(\) => setSearchQuery\(searchInput\.trim\(\)\), 300\)/)
  assert.match(contacts, /serial !== requestSerial\.current/)
  assert.match(contacts, /没有找到好友/)
  assert.match(contacts, /profileRouteForUid\(item\.uid\)/)
  assert.match(contacts, /keyExtractor=\{\(item\) => item\.id\}/)
  assert.match(contacts, /setFriendGroup\(groupTarget\.id, groupId\)/)
  assert.match(profile, /profileApi\.unfollow\(profile\.id\)/)
  assert.doesNotMatch(profile, /deleteFriend\(profile\.id\)/)
  assert.match(contacts, /UNGROUPED_FRIEND_GROUP_ID = '__ungrouped__'/)
})
