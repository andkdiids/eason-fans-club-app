import assert from 'node:assert/strict'
import test from 'node:test'
import { createAngelGiftRankingApi } from '../src/api/angel-gift-ranking'
import { ApiError,type ApiClient } from '../src/api/client'

function fake(payload:unknown,requests:{path:string;authenticated?:boolean}[]){
 return {get:async <T>(path:string,options?:{authenticated?:boolean})=>{requests.push({path,authenticated:options?.authenticated});if(payload instanceof Error)throw payload;return payload as T}} as Pick<ApiClient,'get'>
}
test('ranking summary is authenticated and disabled API returns null, never simulated totals',async()=>{
 const requests:{path:string;authenticated?:boolean}[]=[]
 assert.deepEqual(await createAngelGiftRankingApi(fake({ok:true,data:{lifetimeDraws:727,periodDraws:127,internal:'hidden'}},requests)).summary('period'),{lifetimeDraws:727,periodDraws:127})
 assert.deepEqual(requests,[{path:'/api/angel-gift/ranking?scope=summary&campaignId=period',authenticated:true}])
 assert.equal(await createAngelGiftRankingApi(fake(new ApiError(404,'RANKING_DISABLED','disabled'),[])).summary(),null)
 await assert.rejects(createAngelGiftRankingApi(fake({ok:true,data:{lifetimeDraws:-1,periodDraws:0}},[])).summary(),error=>error instanceof ApiError&&error.code==='API_CONTRACT_ERROR')
})
test('server rank order and hidden denominator are preserved without copying private or hidden fields',async()=>{
 const payload={ok:true,data:{kind:'BLACK',page:1,pageSize:100,total:2,rows:[{user:{uid:727,nickname:'QA',avatarUrl:null},rank:2,score:74,complete:true,progress:null,cost:999,hiddenBadge:'secret'},{user:{uid:728,nickname:'QA2',avatarUrl:null},rank:2,score:74,complete:false}],my:{rank:2,actualDraws:80,score:74,complete:true,locked:true,progress:{collected:11,total:null}},stats:{periodDraws:80,periodParticipants:3,periodComplete:1,lifetimeDraws:727,lifetimeParticipants:8}}}
 const result=await createAngelGiftRankingApi(fake(payload,[])).board('period','BLACK',1)
 assert.deepEqual(result.rows.map(x=>x.rank),[2,2])
 assert.equal(result.my?.progress?.total,null);assert.equal(result.my?.locked,true)
 assert.ok(!JSON.stringify(result).includes('secret'));assert.ok(!('cost'in result.rows[0]))
 await assert.rejects(createAngelGiftRankingApi(fake(payload,[])).board('period','FORTUNE',1))
})
test('public worn frames are bounded and retain original source and placement',async()=>{
 const requests:{path:string;authenticated?:boolean}[]=[]
 const frames=await createAngelGiftRankingApi(fake({frames:{'727':{imageUrl:'/frame.gif',avatarScale:.8,frameScale:1,avatarOffsetX:-10,avatarOffsetY:3},'1':{imageUrl:'/other.gif',avatarScale:.7,frameScale:1,avatarOffsetX:0,avatarOffsetY:0}}},requests)).frames([727,727,-5])
 assert.deepEqual(Object.keys(frames),['727'])
 assert.equal(frames['727'].imageUrl,'/frame.gif');assert.equal(frames['727'].avatarOffsetX,-10)
 assert.equal(requests[0].path,'/api/avatar-frames/equipped?uids=727')
})

test('V2 reference board keeps real attempts, unknown completion and no formal points',async()=>{
 const payload={ok:true,data:{kind:'FORTUNE',page:1,pageSize:100,total:1,reference:true,referenceUnsettled:false,rows:[{user:{uid:727,nickname:'QA',avatarUrl:null},rank:1,score:118,complete:null,points:0,bestRank:null,validDraws:118,historicalActual:true,historicalActualPeriods:1}],my:{rank:null,referenceRank:1,rankReason:'HISTORICAL_INCOMPLETE',points:0,validDraws:118,historicalActualPeriods:1,bestRank:null},stats:{periodDraws:118,periodParticipants:1,periodComplete:0,lifetimeDraws:118,lifetimeParticipants:1}}}
 const result=await createAngelGiftRankingApi(fake(payload,[])).board('history','FORTUNE',1)
 assert.deepEqual([result.reference,result.rows[0].complete,result.rows[0].validDraws,result.rows[0].points,result.my?.referenceRank,result.my?.rank],[true,null,118,0,1,null])
})

 test('V3 personal public identity is optional, filtered and does not change server ordering',async()=>{
 const payload={ok:true,data:{kind:'FORTUNE',page:1,pageSize:100,total:0,rows:[],my:{user:{uid:727,nickname:'Mine',avatarUrl:null,hidden:'private'},rank:null,referenceRank:42,actualDraws:7,score:7,complete:null},stats:{periodDraws:7,periodParticipants:1,periodComplete:0,lifetimeDraws:7,lifetimeParticipants:1}}}
 const result=await createAngelGiftRankingApi(fake(payload,[])).board('period','FORTUNE',1)
 assert.deepEqual(result.my?.user,{uid:727,nickname:'Mine',avatarUrl:null});assert.equal(result.my?.referenceRank,42);assert.equal(result.rows.length,0)
 })

 test('V3.1 ownership progress and public completion count remain explicit',async()=>{
  const payload={ok:true,data:{kind:'FORTUNE',page:1,pageSize:100,total:1,rows:[{user:{uid:727,nickname:'QA',avatarUrl:null},rank:1,score:8,complete:null,progress:{collected:3,total:3,basis:'OWNERSHIP',ownedComplete:true}}],my:{rank:1,actualDraws:8,progress:{collected:3,total:3,basis:'OWNERSHIP',ownedComplete:true}},stats:{periodDraws:8,periodParticipants:1,periodComplete:0,periodOwnedComplete:1,lifetimeDraws:8,lifetimeParticipants:1}}}
  const result=await createAngelGiftRankingApi(fake(payload,[])).board('period','FORTUNE',1)
  assert.deepEqual(result.my?.progress,{collected:3,total:3,basis:'OWNERSHIP',ownedComplete:true});assert.equal(result.stats.periodOwnedComplete,1);assert.equal(result.rows[0].complete,null)
 })
