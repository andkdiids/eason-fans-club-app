import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
const read=(name:string)=>readFileSync(name,'utf8')
test('daily prescription paper-plane menu is inside artwork; duplicated title and action footer removed',()=>{
 const page=read('app/daily-prescription.tsx'),menu=read('src/components/PrescriptionActionMenu.tsx')
 assert.match(page,/<PrescriptionArtwork[^>]+\/>\s*<PrescriptionActionMenu draw=\{prescription.draw\}/)
 assert.doesNotMatch(page,/styles\.actions|styles\.songTitle|<PrescriptionSaveAction|<PrescriptionShareAction/)
 assert.match(menu,/trigger:\{position:'absolute',top:8,right:8/)
 assert.match(menu,/<PrescriptionSaveAction menuItem draw=\{draw\}/)
 assert.match(menu,/<PrescriptionShareAction menuItem draw=\{draw\}/)
 assert.match(menu,/Clipboard\.setStringAsync\(draw\.lyric\.text\)/)
 assert.match(menu,/useNativePopupBlocker\(open\)/)
})
test('all shared native icon controls use paper planes, no alternate three-node or square-up share symbol',()=>{
 const global=read('src/components/GlobalShareButton.tsx'),prescription=read('src/components/PrescriptionShareAction.tsx'),profile=read('src/components/FullProfileView.tsx')
 assert.match(global,/<SharePlaneIcon/);assert.match(prescription,/<SharePlaneIcon/);assert.match(profile,/share: \{ ios: 'paperplane', android: 'send', web: 'send' \}/)
 assert.doesNotMatch(global+prescription+profile,/square\.and\.arrow\.up|android: 'share'/)
})
