import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { getRankingColumns, firstPastRankingPeriod } from '../src/lib/angel-gift-ranking-layout'

test('ranking four-column layout leaves usable identity and original frame slot from 320 to tablet',()=>{
 for(const width of [320,360,390,768]) for(const history of [false,true]){
  const c=getRankingColumns(width,history)
  const inner=width-16-2*c.padding-3*c.gap
  const identity=inner-c.rank-c.score-c.progress
  assert.ok(identity-c.slot-c.gap>=52,`identity too small: ${width} history=${history}`)
  assert.ok(c.slot>c.avatar)
  assert.ok(c.progress>=72)
 }
})

test('current, history, and own rows reuse four aligned columns; scores remain server values',()=>{
 const source=readFileSync(new URL('../app/angel-gift/ranking.tsx',import.meta.url),'utf8')
 assert.ok(source.includes('getRankingColumns(width,scope===\'history\')'))
 assert.ok(source.includes('ListHeaderComponent={<>{header}{tableHeader}{ownRow}</>}'))
 assert.ok(source.includes('renderRankingRow({...board.my'))
 assert.ok(source.includes('fmt(history?item.validDraws:item.score)'))
 for(const c of ['columns.rank','columns.score','columns.progress']){
  assert.ok(source.split(c).length>=3,`missing shared header/row width ${c}`)
 }
 assert.ok(source.includes('state?.key===key'))
 assert.ok(source.includes('sessionGeneration'))
 assert.ok(source.includes('if(!active)return;setState({key,...result})'))
})

test('direct personal archive can recover server-filtered past catalog without assuming emptiness',()=>{
 const eligible=[{id:'active',status:'ACTIVE'},{id:'populated',status:'ENDED',sealed:true}]
 assert.equal(firstPastRankingPeriod(eligible)?.id,'populated')
 assert.equal(firstPastRankingPeriod([{id:'active',status:'ACTIVE'}]),undefined)
 const source=readFileSync(new URL('../app/angel-gift/ranking.tsx',import.meta.url),'utf8')
 assert.ok(source.includes("if(scope==='past'&&!campaignId){"))
 assert.ok(source.includes("angelGiftRankingApi.board('period',kind,1)"))
 assert.ok(source.includes("if(!result.periods)throw new Error('PERIOD_CATALOG_MISSING')"))
 assert.ok(source.includes('else setState({key,catalogEmpty:true})'))
 assert.ok(source.includes("scope==='past'&&current?.catalogEmpty"))
 assert.ok(source.includes("periodState?.owner===owner"))
})
