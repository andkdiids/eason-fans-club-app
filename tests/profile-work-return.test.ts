import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

const profile = readFileSync('src/components/FullProfileV7View.tsx','utf8').replaceAll('\r\n','\n')
const start = profile.indexOf('  const selectWorkType = useCallback')
const end = profile.indexOf('\n\n  const closeHistory',start)
const callbackSource = profile.slice(start,end)
type WorkType = 'posts'|'salon'|'beethoven'

function fixture(self:boolean, section:'published'|'groups'|'favorites', publicFavoritesOpen=false) {
  const state = {type:'posts' as WorkType, section, collection:'group-a' as string|null, groupOwner:self?null:27 as number|null, publicFavoritesOpen}
  const calls:string[]=[]
  const scope = {
    useCallback:(fn:unknown)=>fn,
    setWorkType:(type:WorkType)=>{state.type=type},
    setSelectedPostCollection:(collection:null)=>{state.collection=collection},
    setPublicGroupOwnerUid:(uid:null)=>{state.groupOwner=uid},
    setPublicFavoritesOpen:(open:boolean)=>{state.publicFavoritesOpen=open},
    setPostSection:(next:typeof section)=>{state.section=next},
    setSelectedMuseumCollection:()=>assert.fail('museum must not be reset'),
    content:{published:{status:'idle'},drafts:{status:'loaded'},salon:{status:'idle'}},
    isSelf:self,
    loadContent:(id:string)=>{calls.push(id)},
    router:{push:()=>assert.fail('must remain on the same profile'),back:()=>assert.fail('must not go back')},
  }
  const source=ts.transpileModule(callbackSource+'\nselectWorkType;', {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
  const select=runInNewContext(source,scope) as (type:WorkType)=>void
  return {state,calls,select}
}

test('reselecting Posts directly returns from own collection grid or saved posts without changing route or museum',()=>{
  for(const section of ['groups','favorites'] as const){
    const f=fixture(true,section)
    f.select('posts')
    assert.equal(f.state.section,'published')
    assert.equal(f.state.collection,null)
    assert.deepEqual(f.calls,['published'])
  }
})

test('reselecting Posts dismisses another user public collection and favorites state',()=>{
  const f=fixture(false,'published',true)
  f.select('posts')
  assert.equal(f.state.collection,null)
  assert.equal(f.state.groupOwner,null)
  assert.equal(f.state.publicFavoritesOpen,false)
  assert.deepEqual(f.calls,['published'])
})

test('switching from an open collection to Salon still loads actual grid and Posts returns directly',()=>{
  const f=fixture(true,'groups')
  f.select('salon')
  assert.equal(f.state.type,'salon')
  assert.equal(f.state.collection,null)
  f.select('posts')
  assert.equal(f.state.section,'published')
  assert.deepEqual(f.calls,['salon','published'])
})
