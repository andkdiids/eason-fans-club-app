import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const home = readFileSync('app/(tabs)/home.tsx', 'utf8')
const center = readFileSync('src/components/EcenterSheet.tsx', 'utf8')

test('Home Hero is an image-only global slide carousel with no per-user greeting', () => {
  const carousel = readFileSync('src/components/HomeHeroCarousel.tsx', 'utf8')
  assert.match(home, /<HomeHeroCarousel slides=\{heroSlides\}/)
  assert.match(carousel, /testID="home-brand-banner"/)
  assert.match(carousel, /source=\{\{ uri: localUri \|\| source, cache: 'force-cache' \}\}/)
  assert.match(carousel, /resizeMode="cover"/)
  assert.match(carousel, /aspectRatio: 16 \/ 9/)
  assert.match(carousel, /pagingEnabled/)
  assert.match(carousel, /slides\.length > 1/)
  assert.doesNotMatch(home, /homeGreeting|homeDateLabel|homeEditorialLine|heroPane|heroDisc|轻触换一句|今日一句|EASON FANS CLUB · 今天/)
  assert.doesNotMatch(home, /heroImage.*user|user.*heroImage|上传首页|编辑首页/)
})

test('Hero refreshes from the public configuration and does not interfere with Home scroll', () => {
  assert.match(home, /homeApi\.hero\(\)/)
  assert.match(home, /commitHeroSlides\(slides\)/)
  assert.match(home, /Image\.prefetch\(slides\[0\]\.imageUrl\)/)
  assert.match(home, /HOME_HERO_FALLBACK/)
  assert.match(home, /getCachedGlobalHomeHeroSlides/)
  assert.match(home, /ref=\{scrollRef\}/)
  assert.match(home, /RefreshControl refreshing=\{refreshing\}/)
  assert.doesNotMatch(home, /GestureDetector|Gesture\.Pan/)
})

test('Home links to separate actual daily pages without submitting duplicate claims', () => {
  const checkin = readFileSync('app/checkin.tsx', 'utf8')
  const prescription = readFileSync('app/daily-prescription.tsx', 'utf8')
  assert.ok(home.includes("route: '/checkin' as const, testID: 'home-today-checkin'"))
  assert.ok(home.includes("route: '/daily-prescription' as const, testID: 'home-today-prescription'"))
  assert.ok(home.includes('router.push(item.route!)'))
  for (const removed of ['checkinApi.create(', 'prescriptionApi.draw(', 'home-today-interactions']) assert.ok(!home.includes(removed))
  for (const guard of ['mutationLock.current = true','checkinApi.create(','checkinMutationCompleted(current)']) assert.ok(checkin.includes(guard))
  for (const guard of ['prescriptionApi.draw()','prescriptionMutationCompleted(current)']) assert.ok(prescription.includes(guard))
  assert.ok(home.includes('accountMatches = dataOwner ==='))
})

test('Home uses real balance, keeps Ecenter sheet and offers only valid discovery navigation', () => {
  assert.match(home, /dailyDisplayKey\('points'\), pointsApi\.today/)
  assert.match(home, /points\.todayEarned/)
  assert.match(home, /testID="home-ecenter-open"/)
  assert.match(home, /onPress=\{openEcenter\}/)
  assert.match(home, /snapshot\.anywhereDoor\.title/)
  assert.match(home, /router\.push\('\/entertainment'\)/)
  assert.doesNotMatch(home, /postDetailRoute\(snapshot\.anywhereDoor/)
  assert.match(center, /const ECENTER_MAX_VISIBLE_FRACTION = 0\.75/)
  assert.match(center, /const FeatureIcon = memo\(function FeatureIcon/)
})

test('image Hero is theme-independent and daily surfaces still theme correctly without blank loading Home', () => {
  assert.match(home, /const theme = useAppTheme\(\)/)
  assert.match(home, /backgroundColor: theme\.colors\.surface/)
  assert.match(home, /borderColor: theme\.colors\.border/)
  assert.doesNotMatch(home, /styles\.hero, \{[^}]*theme\.colors/)
  assert.match(home, /return <Screen edges=\{\['top'\]\}>/)
  assert.ok(home.includes('homeDailyStatusLabels'))
  assert.doesNotMatch(home, /if \(loading\) return <LoadingView|ImageBackground|LinearGradient/)
})
