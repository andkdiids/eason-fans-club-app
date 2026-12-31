import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
test('account switcher reserves full decorated avatar canvas within row bounds without clipping',()=>{
 const src=readFileSync('src/components/AccountSwitcherSheet.tsx','utf8')
 assert.match(src,/ScrollView removeClippedSubviews=\{false\}/)
 assert.match(src,/saved-account-avatar-canvas[\s\S]*?<Avatar[^>]*size=\{46\} frameCanvasSize=\{62\}/)
 assert.match(src,/avatarCanvas: \{ width: 72, height: 72, alignItems: 'center', justifyContent: 'center', overflow: 'visible'/)
 assert.match(src,/accountRow: \{ minHeight: 78[^\n]*overflow: 'visible'/)
 assert.ok((72-62)/2>=5)
})
