import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(path, 'utf8')

test('Active Syndrome bottom tab uses the document-and-heart vector on every platform', () => {
  const bar = read('src/components/AppTabBar.tsx')
  const icon = read('src/components/ActiveTabDocumentHeart.tsx')

  assert.match(bar, /route: 'active-syndrome', label: '活跃症'/)
  assert.match(bar, /tab\.route === 'active-syndrome'\s*\?\s*<ActiveTabDocumentHeart color=\{color\} focused=\{focused\} \/>/)
  assert.match(icon, /<Svg width=\{23\} height=\{23\} viewBox="0 0 24 24"/)
  assert.match(icon, /strokeLinecap: 'round'/)
  assert.match(icon, /strokeLinejoin: 'round'/)
  assert.match(icon, /strokeWidth: focused \? 2\.2 : 2/)
  assert.match(icon, /<G transform="translate\(0\.70 0\.45\) scale\(0\.87\)">/)
  assert.match(icon, /fill: 'none'/)
  assert.doesNotMatch(icon, /#000|#fff|Image\s*\(/)
})

test('vector has a rounded open document frame, three rules, and an overlapping outlined heart', () => {
  const icon = read('src/components/ActiveTabDocumentHeart.tsx')
  const paths = [...icon.matchAll(/<Path\s+(?:transform="[^"]+"\s+)?d="([^"]+)"/g)].map((match) => match[1])

  assert.equal(paths.length, 5)
  assert.match(icon, /transform="translate\(1\.55 4\.05\) scale\(0\.9\)" d="M17\.2 22\.05/)
  assert.match(paths[0], /A3\.75 3\.75/)
  assert.match(paths[0], /A4\.1 4\.1/)
  assert.match(paths[0], /h3\.5$/)
  assert.equal(paths[1], 'M7.35 8.15h8.25')
  assert.equal(paths[2], 'M7.35 11.15h8.25')
  assert.equal(paths[3], 'M7.35 14.15h3.2')
  assert.match(paths[4], /17\.2 22\.05/)
  assert.match(paths[4], /C15\.55 12\.05 16\.35 12\.8 17\.2 13\.9/)
  assert.match(paths[4], /C21\.95 12\.05 23\.3 13\.8 22\.75 15\.8/)
})

test('tab order, route handling, tinting, and Profile avatar behavior remain unchanged', () => {
  const layout = read('app/(tabs)/_layout.tsx')
  const bar = read('src/components/AppTabBar.tsx')
  const names = [...layout.matchAll(/<Tabs\.Screen name="([^"]+)"/g)].map((match) => match[1])

  assert.deepEqual(names.slice(0, 5), ['easmusic', 'index', 'home', 'active-syndrome', 'profile'])
  assert.match(layout, /<Tabs\.Screen name="active-syndrome" options=\{\{ title: '活跃症', tabBarLabel: '活跃症' \}\}/)
  assert.match(bar, /const color = focused \? theme\.colors\.text : theme\.colors\.textMuted/)
  assert.match(bar, /<Avatar uid=\{userUid\} uri=\{avatarUrl\} label=\{userLabel\} size=\{24\} \/>/)
  assert.match(bar, /onPress=\{activeDoubleAction \? undefined : onSingle\}/)
})
