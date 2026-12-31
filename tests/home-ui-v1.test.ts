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

test('daily check-in and prescription use separate real APIs, inline state and synchronous duplicate guards', () => {
  assert.match(home, /checkinLock\.current \|\| !checkin \|\| checkin\.checkedToday/)
  assert.match(home, /checkinLock\.current = true[\s\S]*checkinApi\.create\(/)
  assert.match(home, /setCheckin\(result\)/)
  assert.match(home, /checkinMutationCompleted\(recoveredStatus\)/)
  assert.match(home, /prescriptionLock\.current \|\| !prescription \|\| prescription\.hasDrawn/)
  assert.match(home, /prescriptionLock\.current = true[\s\S]*prescriptionApi\.draw\(\)/)
  assert.match(home, /setPrescription\(result\)/)
  assert.match(home, /dailyQueue\.current\.run\(\(\) => runHomeDailyMutation\(\(\) => checkinApi\.create/)
  assert.match(home, /dailyQueue\.current\.run\(\(\) => runHomeDailyMutation\(\(\) => prescriptionApi\.draw/)
  assert.match(home, /prescriptionMutationCompleted\(recoveredStatus\)/)
  assert.match(home, /checkin\.todayCheckIn\.points/)
  assert.match(home, /prescription\.draw\?\.lyric\?\.text/)
  assert.match(home, /router\.push\('\/checkin'\)/)
})

test('Home uses real balance, keeps Ecenter sheet and offers only valid discovery navigation', () => {
  assert.match(home, /pointsApi\.today\(\)/)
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
  assert.match(home, /loading \? '正在读取状态'/)
  assert.doesNotMatch(home, /if \(loading\) return <LoadingView|ImageBackground|LinearGradient/)
})
