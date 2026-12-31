import assert from 'node:assert/strict'
import test from 'node:test'
import { appendPlazaPinnedPosts, orderPlazaPinnedPosts, plazaPinLabel, plazaPinRank, plazaPinMasonryGroup, plazaPostPinned, refreshPlazaPinnedPosts } from '../src/lib/plaza-pinned'
import { createMasonryBands, createOrderedMasonryBands, splitMasonryColumns } from '../src/lib/masonry'
import { mergeRefreshedPlazaPosts, findMasonryScrollAnchor, resolveMasonryScrollAnchorOffset } from '../src/lib/plaza-refresh'

const pin = (id:string, estimate=120, measured=120) => ({id,isPinned:true,activityPinned:false,estimate,measured})
const activity = (id:string, estimate=120, measured=120) => ({id,isPinned:false,activityPinned:true,estimate,measured})
const normal = (id:string, estimate=120, measured=120) => ({id,isPinned:false,activityPinned:false,estimate,measured})
const ids = (posts:readonly {id:string}[]) => posts.map(post=>post.id)

test('reproduces native prepend bug and keeps existing pins above ordinary refresh and page append',()=>{
  const current=[pin('p1'),pin('p2'),normal('old1'),normal('old2')]
  const refreshed=[pin('p1'),pin('p2'),normal('new'),normal('old1')]
  assert.deepEqual(ids(mergeRefreshedPlazaPosts(current,refreshed)),['new','p1','p2','old1','old2'])
  const corrected=refreshPlazaPinnedPosts(current,refreshed,true)
  assert.deepEqual(ids(corrected),['p1','p2','new','old1','old2'])
  const more=appendPlazaPinnedPosts(corrected,[normal('old2'),normal('next'),normal('next')])
  assert.deepEqual(ids(more),['p1','p2','new','old1','old2','next'])
  assert.equal(more[4], current[3])
})

test('refresh respects current server pin order, removes stale absent pins only with complete prefix, handles pin/unpin without fabricated flags',()=>{
  const current=[pin('old-pinned'),pin('stale-pin'),activity('activity'),normal('normal'),normal('older-page')]
  const refreshed=[pin('fresh'),{...normal('old-pinned')},activity('activity'),normal('normal')]
  const result=refreshPlazaPinnedPosts(current,refreshed,true)
  assert.deepEqual(ids(result),['fresh','activity','old-pinned','normal','older-page'])
  assert.equal(result.find(p=>p.id==='old-pinned')?.isPinned,false)
  assert.equal(result.some(p=>p.id==='stale-pin'),false)
  const partial=refreshPlazaPinnedPosts(current,[pin('fresh')],true)
  assert.ok(partial.some(p=>p.id==='stale-pin'))
  assert.deepEqual(ids(refreshPlazaPinnedPosts(current,[normal('normal')],false)),['normal','older-page'])
  assert.equal(plazaPinLabel({isPinned:true,activityPinned:true}),'置顶')
  assert.equal(plazaPinLabel({activityPinned:true}),'活动置顶')
  assert.equal(plazaPinLabel({isPinned:('false' as unknown as boolean)}),null)
})

test('duplicate page can update explicit authoritative pin flags without replacing the card payload',()=>{
  const a={...normal('a'),title:'keep current'}
  const next=appendPlazaPinnedPosts([a,normal('b')],[{...pin('a'),title:'stale title'},activity('c')])
  assert.deepEqual(ids(next),['a','c','b'])
  assert.equal(next[0].isPinned,true)
  assert.equal((next[0] as typeof a).title,'keep current')
  const demoted=appendPlazaPinnedPosts(next,[normal('a')])
  assert.deepEqual(ids(demoted),['c','a','b'])
})

test('measured masonry group barrier keeps every ordinary card below every pin even with wildly mismatched estimates, without dropping cards',()=>{
  const input=[normal('new',100,100),pin('p1',450,100),pin('p2',60,900),pin('p3',50,200),activity('a1',80,500),normal('old1',100,180),normal('old2',120,120)]
  const ordered=orderPlazaPinnedPosts(input)
  const groups=splitMasonryColumns(ordered,p=>p.estimate,10,plazaPinRank)
  const bands=createMasonryBands(groups,p=>p.measured,p=>p.id,200,10,plazaPinRank)
  const absolute=[] as {id:string;top:number;height:number;rank:number}[]
  let y=0
  for(const band of bands){
    for(const p of band.placements) absolute.push({id:p.key,top:y+p.top,height:p.height,rank:plazaPinRank(p.item)})
    y+=band.height
  }
  assert.equal(absolute.length,input.length)
  assert.equal(new Set(absolute.map(p=>p.id)).size,input.length)
  assert.ok(Math.min(...absolute.filter(p=>p.rank===3).map(p=>p.top))>=Math.max(...absolute.filter(p=>p.rank<3).map(p=>p.top+p.height))+10)
  assert.ok(Math.min(...absolute.filter(p=>p.rank===2).map(p=>p.top))>=Math.max(...absolute.filter(p=>p.rank===1).map(p=>p.top+p.height))+10)
  // Initial first pin is still anchored under a refresh while already scrolled.
  const anchor=findMasonryScrollAnchor(bands,1000,p=>p.id)
  assert.ok(anchor)
  const updated=orderPlazaPinnedPosts([pin('new-pin',60,200),...input])
  const newer=createMasonryBands(splitMasonryColumns(updated,p=>p.estimate,10,plazaPinRank),p=>p.measured,p=>p.id,200,10,plazaPinRank)
  assert.ok(resolveMasonryScrollAnchorOffset(newer,anchor!,p=>p.id)!>=0)
})

test('ordinary-only group keeps existing shortest-column layout and sequence',()=>{
  const posts=[normal('a',100,100),normal('b',90,90),normal('c',40,40)]
  const original=splitMasonryColumns(posts,p=>p.estimate,12)
  const grouped=splitMasonryColumns(posts,p=>p.estimate,12,plazaPinRank)
  assert.deepEqual(grouped,original)
  assert.deepEqual(createMasonryBands(grouped,p=>p.measured,p=>p.id,60,12,plazaPinRank),createMasonryBands(original,p=>p.measured,p=>p.id,60,12))
  assert.ok(posts.every(p=>!plazaPostPinned(p)))
})

test('manual and activity pin cards fill the same pin region without letting normal posts cross it',()=>{
 const input=orderPlazaPinnedPosts([pin('p1',120,120),pin('p2',120,120),pin('p3',120,120),activity('event',120,120),normal('next',120,120)])
 const columns=splitMasonryColumns(input,p=>p.estimate,10,plazaPinMasonryGroup)
 const bands=createMasonryBands(columns,p=>p.measured,p=>p.id,500,10,plazaPinMasonryGroup)
 const positions=bands.flatMap((band)=>band.placements.map(p=>({id:p.key,top:band.index*500+p.top,height:p.height})))
 const p3=positions.find(p=>p.id==='p3')!,event=positions.find(p=>p.id==='event')!,next=positions.find(p=>p.id==='next')!
 assert.equal(p3.top,event.top)
 assert.ok(next.top>=Math.max(p3.top+p3.height,event.top+event.height)+10)
})

test('unpinning fills the odd final pin row, using measured heights without placing an ordinary card above a pin',()=>{
 const posts=[pin('p1'),activity('p2'),activity('p3'),pin('removed'),normal('ordinary')]
 const refreshed=refreshPlazaPinnedPosts(posts,[pin('p1'),activity('p2'),activity('p3'),normal('removed'),normal('ordinary')],true)
 const place=(items:typeof posts)=>createOrderedMasonryBands(orderPlazaPinnedPosts(items),p=>p.measured,p=>p.id,200,10).flatMap(b=>b.placements.map(p=>({...p,top:b.index*200+p.top})))
 const rows=place(refreshed)
 const last=rows.find(p=>p.key==='p3')!,demoted=rows.find(p=>p.key==='removed')!
 assert.equal(last.top,demoted.top)
 assert.notEqual(last.column,demoted.column)
 for(const sample of [refreshed,refreshed.map((p,i)=>({...p,measured:[500,30,180,60,240][i]}))]){
   const result=place(sample)
   const visual=[...result].sort((a,b)=>a.top-b.top||a.column-b.column).map(p=>p.key)
   assert.deepEqual(visual,orderPlazaPinnedPosts(sample).map(p=>p.id))
   assert.equal(new Set(result.map(p=>p.key)).size,sample.length)
   for(const col of [0,1]){
     const cards=result.filter(p=>p.column===col).sort((a,b)=>a.top-b.top)
     for(let i=1;i<cards.length;i++)assert.ok(cards[i].top>=cards[i-1].top+cards[i-1].height+10)
   }
 }
})