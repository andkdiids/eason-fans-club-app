import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { paletteColor } from '../src/features/beethoven/core/color'
import { createStudioPdf,studioQr,publicStudioUrl } from '../src/features/beethoven/core/print-pdf'
import { completedBeads,applyCraftCell,craftDisplay } from '../src/features/beethoven/core/craft'
import { decodeOwnedStudioDraft,ownedStudioDraftName } from '../src/features/beethoven/core/studio-ownership'
import { createDefaultLayerStack,defaultBeadSettings } from '../src/features/beethoven/core/compat'
const palette=Array.from({length:35},(_,i)=>paletteColor('MARD','221','A'+i,'色号'+i,'#'+(i*193503+34000).toString(16).padStart(6,'0')))
const cells=Array.from({length:58*31},(_,i)=>i%35)
const pattern={width:58,height:31,palette,cells}
test('print PDF emits QR, cover, full material pagination and all four boards; each xref points to actual object',()=>{
 const url=publicStudioUrl('project-a'),qr=studioQr(url)
 assert.ok(qr.size>20);assert.equal(qr.data.length,qr.size*qr.size)
 assert.throws(()=>studioQr('https://evil.invalid/studio/project/project-a'))
 const bytes=createStudioPdf(pattern,'合成拼豆图纸',url),pdf=new TextDecoder().decode(bytes)
 assert.match(pdf,/^%PDF-1\.4/)
 assert.match(pdf,/\/Count 7\b/)
 assert.match(pdf,/\/UniGB-UCS2-H/)
 const xref=Number(pdf.match(/startxref\n(\d+)/)?.[1]);assert.equal(pdf.slice(xref,xref+4),'xref')
 const entries=pdf.slice(xref).split('\n').slice(3).filter(line=>/^\d{10} 00000 n /u.test(line))
 entries.forEach((e,i)=>assert.equal(pdf.slice(Number(e.slice(0,10))).startsWith((i+1)+' 0 obj'),true))
 if(process.env.ECFC_PDF_QA)writeFileSync(process.env.ECFC_PDF_QA,bytes)
})
test('craft manipulation marks only real cells and selected colors, leaves underlying pattern untouched',()=>{
 const base={...pattern,cells:[...cells]};base.cells[1]=-1
 const old=[0,1,-1,0,100000];assert.deepEqual(completedBeads(base,old),[0])
 const completed=applyCraftCell(base,[0],2,true,2);assert.deepEqual(completed,[0,2])
 assert.equal(applyCraftCell(base,completed,3,true,2),completed)
 assert.equal(applyCraftCell(base,completed,1,true,null),completed)
 assert.deepEqual(applyCraftCell(base,completed,2,false,2),[0])
 const display=craftDisplay(base,completed,2);assert.notDeepEqual(base.cells,display.cells);assert.deepEqual(base.cells.slice(0,4),[0,-1,2,3]);assert.equal(base.palette.length,35)
})
test('draft metadata remains owner-bound and can clear physical cover without leaking reference',()=>{
 const draft={id:'project-a',title:'fixture',description:'描述',physicalCoverImage:null,data:{version:2,tool:'beads',settings:defaultBeadSettings,pattern,completed:[0],layers:createDefaultLayerStack()},updatedAt:'2026-12-30T00:00:00Z',ownerId:'a',version:2}
 assert.equal(ownedStudioDraftName('a'),'beethoven-draft-v2-a.json')
 assert.equal(decodeOwnedStudioDraft(draft,'b'),null)
 const decoded=decodeOwnedStudioDraft(draft,'a')
 assert.equal(decoded?.description,'描述');assert.equal(decoded?.physicalCoverImage,null);assert.equal(decoded?.data.completed[0],0)
})
test('native craft editor, physical cover upload, PDF and branded sharing are reachable',()=>{
 const read=(p:string)=>readFileSync(p,'utf8')
 assert.match(read('app/beethoven/editor.tsx'),/router\.push\("\/beethoven\/craft"/)
 assert.match(read('app/beethoven/craft.tsx'),/craftDisplay\(session\.data\.pattern,marked,color\)/)
 assert.match(read('app/beethoven/craft.tsx'),/completed:\[\.\.\.markedRef\.current\]/)
 assert.match(read('app/beethoven/preview.tsx'),/uploadPhysicalCover\(asset\.uri,isCurrent\)/)
 assert.match(read('app/beethoven/preview.tsx'),/PDF打印稿/)
 assert.match(read('src/features/beethoven/core/device-publish.ts'),/\/api\/uploads\/studio-physical-cover/)
 assert.match(read('src/features/beethoven/core/device-publish.ts'),/\/share-card/)
 assert.match(read('app/beethoven/project/[projectId].tsx'),/shareStudioPoster\(project\.id,current\)/)
})
