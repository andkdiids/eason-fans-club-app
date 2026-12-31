import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
const read = (name: string) => readFileSync(name,'utf8')
test('social entries, search, groups and controls scroll inside the virtualized contact list header',()=>{
  const contacts=read('src/components/active/ActiveContactsPanel.tsx')
  const header=contacts.slice(contacts.indexOf('ListHeaderComponent='),contacts.indexOf('data={directory.rows}'))
  for(const content of ['SocialNotificationEntries','搜索好友','styles.groupRow','styles.controls','onLayout']) assert.ok(header.includes(content),content)
  assert.match(contacts,/scrollToOffset\(\{ offset: offset \+ headerHeight, animated: false \}\)/)
  assert.match(contacts,/getItemLayout=.*?[\s\S]*?offset: headerHeight \+ \(row\?\.offset \?\? 0\)/)
})
test('focused Active Syndrome double tap scrolls current friends page to top exactly once, without switching tab or reloading',()=>{
  const bar=read('src/components/AppTabBar.tsx'), active=read('src/components/ActiveSyndromeOverlay.tsx'), contacts=read('src/components/active/ActiveContactsPanel.tsx')
  assert.match(bar,/activeDoubleAction = focused && \(tab\.route === 'home' \|\| tab\.route === 'index' \|\| tab\.route === 'active-syndrome'\)/)
  assert.match(active,/doublePress: \(\) => \{ if \(activeTab === 'friends'\) setFriendsScrollTop/)
  assert.match(active,/scrollTopRequest=\{friendsScrollTop\}/)
  assert.match(contacts,/scrollTopRequest > handledScrollTop.current[\s\S]*?scrollToOffset\(\{ offset: 0, animated: true \}\)/)
})
