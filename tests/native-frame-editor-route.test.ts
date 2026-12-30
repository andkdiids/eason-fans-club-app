import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source=(name:string)=>readFileSync(new URL('../'+name,import.meta.url),'utf8')

test('avatar frame collection and Beethoven open the same authenticated creator route',()=>{
  assert.match(source('app/_layout.tsx'),/<Stack\.Screen name="avatar-frame-editor"\s*\/>/)
  assert.match(source('app/avatar-frames.tsx'),/accessibilityLabel="创作头像框"[^\r\n]*?disabled=\{busy\}[^\r\n]*?router\.push\('\/avatar-frame-editor'\)/)
  assert.match(source('app/beethoven/index.tsx'),/accessibilityLabel="创作头像框"[^\r\n]*?if \(isCurrent\(\)\) router\.push\('\/avatar-frame-editor'\)/)
  const editor=source('app/avatar-frame-editor.tsx')
  assert.match(editor,/auth\.user\?<EditorAccount key=\{auth\.user\.id\+':'\+auth\.sessionGeneration\}/)
  assert.match(editor,/<EditorButton label=\{'确认投稿'\} onPress=\{\(\)=>setForm\(true\)\}/)
  assert.match(editor,/!\['是','否'\]\.includes\(ai\.trim\(\)\)/)
})
