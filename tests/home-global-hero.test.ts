import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { areHomeHeroSlidesEqual, getCachedGlobalHomeHeroSlides, normalizeGlobalHomeHeroSlides, rememberGlobalHomeHeroSlides } from '../src/lib/home-hero'

const home = readFileSync('app/(tabs)/home.tsx', 'utf8')
const api = readFileSync('src/api/home.ts', 'utf8')
const carousel = readFileSync('src/components/HomeHeroCarousel.tsx', 'utf8')
const storage = readFileSync('src/lib/home-hero-storage.ts', 'utf8')
const rootLayout = readFileSync('app/_layout.tsx', 'utf8')
const tabLayout = readFileSync('app/(tabs)/_layout.tsx', 'utf8')
const appConfig = readFileSync('app.json', 'utf8')

test('V3 slides preserve Web order, accept HTTPS only, and retain GIF URLs', () => {
  const slides = normalizeGlobalHomeHeroSlides({ slides: [
    { imageUrl: 'https://media.ecfc.fans/home/first.gif' },
    { imageUrl: 'https://media.ecfc.fans/home/second.webp' },
    { imageUrl: 'javascript:alert(1)' },
    { imageUrl: 'http://example.com/a.png' },
  ] })
  assert.deepEqual(slides, [
    { imageUrl: 'https://media.ecfc.fans/home/first.gif' },
    { imageUrl: 'https://media.ecfc.fans/home/second.webp' },
  ])
  assert.deepEqual(normalizeGlobalHomeHeroSlides({ slides: [] }), [])
})

test('V2 single-image response remains compatible until the V3 Server release is deployed', () => {
  assert.deepEqual(normalizeGlobalHomeHeroSlides({ imageUrl: 'https://media.ecfc.fans/home/legacy.webp' }), [
    { imageUrl: 'https://media.ecfc.fans/home/legacy.webp' },
  ])
  assert.deepEqual(normalizeGlobalHomeHeroSlides({ imageUrl: null }), [])
  assert.match(api, /normalizeGlobalHomeHeroSlides/)
  assert.match(api, /apiClient\.get<unknown>\('\/api\/mobile\/home-hero'\)/)
  assert.doesNotMatch(api, /hero:[^\n]*authenticated: true/)
})

test('session cache retains only last successful non-empty slides and detects unchanged responses', () => {
  const slides = normalizeGlobalHomeHeroSlides({ slides: [
    { imageUrl: 'https://media.ecfc.fans/home/one.webp' },
    { imageUrl: 'https://media.ecfc.fans/home/two.webp' },
  ] })
  rememberGlobalHomeHeroSlides(slides)
  assert.deepEqual(getCachedGlobalHomeHeroSlides(), slides)
  assert.equal(areHomeHeroSlidesEqual(slides, [...slides]), true)
  assert.equal(areHomeHeroSlidesEqual(slides, slides.slice(1)), false)
  rememberGlobalHomeHeroSlides([])
  assert.deepEqual(getCachedGlobalHomeHeroSlides(), slides, 'an empty/failed refresh must not evict the last good Hero')
})

test('carousel pages every slide, swipes horizontally, and only shows dots for multiple slides', () => {
  assert.match(carousel, /data=\{slides as HomeHeroSlide\[\]\}/)
  assert.match(carousel, /horizontal\s+pagingEnabled/)
  assert.match(carousel, /slides\.length > 1 \? <View[^>]*testID="home-brand-banner-pagination"/)
  assert.match(carousel, /initialNumToRender=\{1\}/)
  assert.match(carousel, /maxToRenderPerBatch=\{2\}/)
  assert.match(carousel, /windowSize=\{3\}/)
  assert.match(carousel, /WEB_HERO_AUTOPLAY_MS = 6000/)
  assert.match(carousel, /accessibilityLabel=\{`私家E院首页展示图，第 \$\{index \+ 1\} 张，共 \$\{slides\.length\} 张`\}/)
})

test('fallback renders immediately for no slides; current cached slides render before background refresh', () => {
  assert.match(carousel, /slides\.length === 0 \? \(/)
  assert.match(carousel, /home-brand-banner-fallback/)
  assert.doesNotMatch(carousel, /home-brand-banner-neutral-placeholder|emptyPlaceholder/)
  assert.match(home, /useState<HomeHeroSlide\[]>\(getCachedGlobalHomeHeroSlides\)/)
  assert.match(home, /<HomeHeroCarousel slides=\{heroSlides\} fallbackSource=\{HOME_HERO_FALLBACK\}/)
  assert.doesNotMatch(home, /heroRequestComplete/)
  assert.match(home, /homeApi\.hero\(\)\.then\(async \(slides\)/)
  assert.match(home, /\}\)\.catch\(\(\) => undefined\)/)
  assert.doesNotMatch(home, /setHeroSlides\(\[\]\).*catch|setHeroSlides\(null\)/)
})

test('Home keeps the intended Header → Hero → Today order and daily sections', () => {
  const header = home.indexOf('<View style={styles.header}>')
  const hero = home.indexOf('<HomeHeroCarousel')
  const today = home.indexOf('>今天</Text>')
  assert.ok(header >= 0 && hero > header && today > hero)
  for (const id of ['home-today-interactions', 'home-status', 'home-ecenter-open', 'home-anywhere-door']) {
    assert.match(home, new RegExp(`testID="${id}"`))
  }
})

test('remote Hero replaces the immediate fallback; Tab return keeps Home mounted and the same image source', () => {
  assert.doesNotMatch(carousel, /defaultSource\s*=/)
  assert.match(carousel, /source=\{\{ uri: localUri \|\| source, cache: 'force-cache' \}\}/)
  assert.match(carousel, /useState\(\(\)=>getCachedHeroMedia\(source\)\)/)
  assert.match(carousel, /backgroundColor: 'transparent'/)
  assert.doesNotMatch(tabLayout, /unmountOnBlur\s*:\s*true/)
  assert.match(home, /areHomeHeroSlidesEqual\(heroSlidesRef\.current, slides\)/)
  assert.match(home, /HOME_HERO_FALLBACK/)
})

test('cold start hydrates the last successful slide manifest before Home can render', () => {
  assert.match(storage, /new File\(Paths\.document, 'home-hero-cache-v1\.json'\)/)
  assert.match(storage, /await cacheFile\.text\(\)/)
  assert.match(storage, /rememberGlobalHomeHeroSlides\(slides\)/)
  assert.match(storage, /cacheFile\.write\(JSON\.stringify\(\{ slides, checkedAt:Date\.now\(\) \}\)\)/)
  assert.match(rootLayout, /hydrateGlobalHomeHeroCache\(\)/)
  assert.match(rootLayout, /if \(!homeHeroCacheReady\) return <LoadingView/)
  assert.match(rootLayout, /<BetaAwareRoot onBootstrapReady=\{markBootstrapReady\} homeHeroCacheReady=\{homeHeroCacheReady\} popupReady=\{launchHidden\} \/>/)
})

test('new Hero is prefetched before replacing the visible list; image failure restores last-good cache', () => {
  assert.match(home, /await Image\.prefetch\(slides\[0\]\.imageUrl\)/)
  assert.match(home, /pendingHeroSlidesRef\.current = slides\s+commitHeroSlides\(slides\)/)
  assert.match(home, /pendingHeroSlidesRef\.current = null\s+commitHeroSlides\(getCachedGlobalHomeHeroSlides\(\)\)/)
  assert.match(home, /forgetCachedGlobalHomeHeroImage\(imageUrl\)/)
  assert.match(carousel, /cache: 'force-cache'/)
})

test('managed Expo Home config and the previous Home stays intact', () => {
  assert.match(appConfig, /"android": \{\s*"package": "fans\.ecfc\.app"/)
  assert.ok(statSync('assets/images/home-hero-fallback.png').size > 1000)
  for (const id of ['home-today-interactions', 'home-status', 'home-ecenter-open', 'home-anywhere-door']) {
    assert.match(home, new RegExp(`testID="${id}"`))
  }
  assert.doesNotMatch(home, /今日一句|轻触换一句|homeGreeting|homeDateLabel|homeEditorialLine|heroPager/)
})
