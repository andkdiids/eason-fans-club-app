import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source=(name:string)=>readFileSync(new URL('../'+name,import.meta.url),'utf8')

test('avatar frame collection and Beethoven open the same authenticated creator route',()=>{
  assert.match(source('app/_layout.tsx'),/<Stack\.Screen name="avatar-frame-editor"\s*\/>/)
  assert.match(source('src/components/AvatarFramesAccount.tsx'),/accessibilityLabel="创作头像框"[^\r\n]*?disabled=\{busy\}[^\r\n]*?router\.push\('\/avatar-frame-editor'\)/)
  const studio=source('app/beethoven/index.tsx')
  assert.ok(studio.includes("type: 'frame', action: () => { if (isCurrent()) router.push('/avatar-frame-editor') }"))
  assert.match(studio,/title: '头像框'/)
  assert.match(studio,/accessibilityLabel=\{option.title\} onPress=\{option.action\}/)
  const editor=source('app/avatar-frame-editor.tsx')
  assert.match(editor,/auth\.user\?<EditorAccount key=\{auth\.user\.id\+':'\+auth\.sessionGeneration\}/)
  assert.match(editor,/<EditorButton label=\{'确认投稿'\} onPress=\{\(\)=>setForm\(true\)\}/)
  assert.match(editor,/!\['是','否'\]\.includes\(ai\.trim\(\)\)/)
})
