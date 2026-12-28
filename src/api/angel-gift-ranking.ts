import { ApiError, apiClient, type ApiClient } from '@/src/api/client'

export type RankingKind = 'FORTUNE' | 'BLACK'
export type RankingScope = 'period' | 'history' | 'archive'
export type RankingProgress = { collected: number; total: number | null; basis?: 'OWNERSHIP'; ownedComplete?: boolean|null }
export type RankingSummary = { lifetimeDraws: number; periodDraws: number }
export type RankingFrame = { imageUrl:string; avatarScale:number; frameScale:number; avatarOffsetX:number; avatarOffsetY:number }
export type RankingPerson = { uid: number | null; nickname: string; avatarUrl: string | null }
export type RankingPeriod = { id: string; title: string; coverUrl: string | null; startsAt: string | null; endsAt: string | null; status: string; sealed?: boolean; ready?: boolean; historicalIncomplete?: boolean }
export type RankingStats = { periodDraws: number; periodParticipants: number; periodComplete: number; periodOwnedComplete?: number; lifetimeDraws: number; lifetimeParticipants: number }
export type RankingRow = { user: RankingPerson; rank: number; score?: number; complete?: boolean | null; progress?: RankingProgress | null; points?: number; listed?: number; participated?: number; bestRank?: number | null; validDraws?:number; historicalActualPeriods?:number; historicalActual?:boolean }
export type RankingMine = { user?:RankingPerson; rank: number | null; referenceRank?:number|null; rankReason?:string; score?: number | null; actualDraws?: number; complete?: boolean | null; locked?: boolean; syncing?: boolean; progress?: RankingProgress | null; points?: number; listed?: number; participated?: number; bestRank?: number | null; validDraws?:number; historicalActualPeriods?:number; historicalActual?:boolean }
export type RankingBoard = { periods?: RankingPeriod[]; current?: RankingPeriod | null; kind: RankingKind; page: number; pageSize: number; total: number; rows: RankingRow[]; my: RankingMine | null; stats: RankingStats; reference?:boolean; referenceUnsettled?:boolean }
export type ArchiveRecord = { id: string; title: string; coverUrl: string | null; startsAt: string | null; endsAt: string | null; status: string; sealed: boolean; evidence: string; syncing: boolean; actualDraws: number; cost: number; freeDraws: number; singles: number; fives: number; tens: number; repeatedBadgeDraws: number; distinctBadges: number; firstDrawAt: string | null; lastDrawAt: string | null; completedAt: string | null; completionOrdinal: number | null; extraDraws: number | null; collected: number; total: number | null; complete: boolean | null; fortuneRank: number | null; blackRank: number | null; fortuneScore: number | null; blackScore: number | null; historicalActual?:boolean }
export type RankingArchive = { lifetimeDraws: number; lifetimeCost: number; currentDraws: number; participated: number; completed: number; fastest: number | null; syncing: boolean; records: ArchiveRecord[]; total: number; page: number; pageSize: number }
const contractError=()=>new ApiError(502,'API_CONTRACT_ERROR','執藥統計資料暫時不可用')
const record=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw contractError();return v as Record<string,unknown>}
const numeric=(v:unknown):number=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)throw contractError();return v}
const nullableNumeric=(v:unknown)=>v===null?null:numeric(v)
const str=(v:unknown):string=>{if(typeof v!=='string')throw contractError();return v}
const nullableStr=(v:unknown)=>v===null?null:str(v)
const bool=(v:unknown):boolean=>{if(typeof v!=='boolean')throw contractError();return v}
const nullableBool=(v:unknown)=>v===null?null:bool(v)
const array=<T>(v:unknown,parse:(item:unknown)=>T,max=1000)=>{if(!Array.isArray(v)||v.length>max)throw contractError();return v.map(parse)}
const optional=<T>(v:unknown,parse:(item:unknown)=>T):T|undefined=>v===undefined?undefined:parse(v)
const envelope=(value:unknown)=>{const data=record(value);if(data.ok!==true)throw contractError();return record(data.data)}
const progress=(value:unknown):RankingProgress=>{const p=record(value);if(p.basis!==undefined&&p.basis!=='OWNERSHIP')throw contractError();return {collected:numeric(p.collected),total:nullableNumeric(p.total),...(p.basis==='OWNERSHIP'?{basis:p.basis,ownedComplete:optional(p.ownedComplete,nullableBool)}:{})}}
const person=(value:unknown):RankingPerson=>{const p=record(value);return {uid:nullableNumeric(p.uid),nickname:str(p.nickname),avatarUrl:nullableStr(p.avatarUrl)}}
const period=(value:unknown):RankingPeriod=>{const p=record(value);return {id:str(p.id),title:str(p.title),coverUrl:nullableStr(p.coverUrl),startsAt:nullableStr(p.startsAt),endsAt:nullableStr(p.endsAt),status:str(p.status),sealed:optional(p.sealed,bool),ready:optional(p.ready,bool),historicalIncomplete:optional(p.historicalIncomplete,bool)}}
const mine=(value:unknown):RankingMine=>{const p=record(value);return {user:optional(p.user,person),rank:nullableNumeric(p.rank),referenceRank:optional(p.referenceRank,nullableNumeric),rankReason:optional(p.rankReason,str),score:optional(p.score,nullableNumeric),actualDraws:optional(p.actualDraws,numeric),complete:optional(p.complete,nullableBool),locked:optional(p.locked,bool),syncing:optional(p.syncing,bool),progress:optional(p.progress,v=>v===null?null:progress(v)),points:optional(p.points,numeric),listed:optional(p.listed,numeric),participated:optional(p.participated,numeric),bestRank:optional(p.bestRank,nullableNumeric),validDraws:optional(p.validDraws,numeric),historicalActualPeriods:optional(p.historicalActualPeriods,numeric),historicalActual:optional(p.historicalActual,bool)}}
const row=(value:unknown):RankingRow=>{const p=record(value);return {user:person(p.user),rank:numeric(p.rank),score:optional(p.score,numeric),complete:optional(p.complete,nullableBool),progress:optional(p.progress,v=>v===null?null:progress(v)),points:optional(p.points,numeric),listed:optional(p.listed,numeric),participated:optional(p.participated,numeric),bestRank:optional(p.bestRank,nullableNumeric),validDraws:optional(p.validDraws,numeric),historicalActualPeriods:optional(p.historicalActualPeriods,numeric),historicalActual:optional(p.historicalActual,bool)}}
const stats=(value:unknown):RankingStats=>{const p=record(value);return {periodDraws:numeric(p.periodDraws),periodParticipants:numeric(p.periodParticipants),periodComplete:numeric(p.periodComplete),periodOwnedComplete:optional(p.periodOwnedComplete,numeric),lifetimeDraws:numeric(p.lifetimeDraws),lifetimeParticipants:numeric(p.lifetimeParticipants)}}
function parseBoard(value:unknown,kind:RankingKind):RankingBoard {
 const p=envelope(value);if(p.kind!==kind)throw contractError()
 return {kind,periods:optional(p.periods,v=>array(v,period)),current:optional(p.current,v=>v===null?null:period(v)),page:numeric(p.page),pageSize:numeric(p.pageSize),total:numeric(p.total),rows:array(p.rows,row,100),my:p.my===null?null:mine(p.my),stats:stats(p.stats),reference:optional(p.reference,bool),referenceUnsettled:optional(p.referenceUnsettled,bool)}
}
function archiveRecord(value:unknown):ArchiveRecord{
 const p=record(value);return {id:str(p.id),title:str(p.title),coverUrl:nullableStr(p.coverUrl),startsAt:nullableStr(p.startsAt),endsAt:nullableStr(p.endsAt),status:str(p.status),sealed:bool(p.sealed),evidence:str(p.evidence),syncing:bool(p.syncing),actualDraws:numeric(p.actualDraws),cost:numeric(p.cost),freeDraws:numeric(p.freeDraws),singles:numeric(p.singles),fives:numeric(p.fives),tens:numeric(p.tens),repeatedBadgeDraws:numeric(p.repeatedBadgeDraws),distinctBadges:numeric(p.distinctBadges),firstDrawAt:nullableStr(p.firstDrawAt),lastDrawAt:nullableStr(p.lastDrawAt),completedAt:nullableStr(p.completedAt),completionOrdinal:nullableNumeric(p.completionOrdinal),extraDraws:nullableNumeric(p.extraDraws),collected:numeric(p.collected),total:nullableNumeric(p.total),complete:nullableBool(p.complete),fortuneRank:nullableNumeric(p.fortuneRank),blackRank:nullableNumeric(p.blackRank),fortuneScore:nullableNumeric(p.fortuneScore),blackScore:nullableNumeric(p.blackScore),historicalActual:optional(p.historicalActual,bool)}
}
function parseArchive(value:unknown):RankingArchive{
 const p=envelope(value);return {lifetimeDraws:numeric(p.lifetimeDraws),lifetimeCost:numeric(p.lifetimeCost),currentDraws:numeric(p.currentDraws),participated:numeric(p.participated),completed:numeric(p.completed),fastest:nullableNumeric(p.fastest),syncing:bool(p.syncing),records:array(p.records,archiveRecord,20),total:numeric(p.total),page:numeric(p.page),pageSize:numeric(p.pageSize)}
}
export function createAngelGiftRankingApi(client:Pick<ApiClient,'get'>=apiClient){
 const request=(params:Record<string,string>)=>client.get<unknown>('/api/angel-gift/ranking?'+new URLSearchParams(params).toString(),{authenticated:true})
 return {
  summary:async(campaignId?:string):Promise<RankingSummary|null>=>{
   try{const p=envelope(await request({scope:'summary',...(campaignId?{campaignId}:{})}));return {lifetimeDraws:numeric(p.lifetimeDraws),periodDraws:numeric(p.periodDraws)}}
   catch(error){if(error instanceof ApiError&&error.status===404&&error.code==='RANKING_DISABLED')return null;throw error}
  },
  board:async(scope:'period'|'history',kind:RankingKind,page:number,campaignId?:string)=>parseBoard(await request({scope,kind,page:String(page),...(scope==='period'&&campaignId?{campaignId}:{})}),kind),
  archive:async(page:number)=>parseArchive(await request({scope:'archive',page:String(page)})),
  frames:async(uids:number[]):Promise<Record<string,RankingFrame>>=>{
   const ids=[...new Set(uids.filter(uid=>Number.isSafeInteger(uid)&&uid>0))].slice(0,100)
   if(!ids.length)return {}
   const p=record(await client.get<unknown>('/api/avatar-frames/equipped?uids='+ids.join(','),{authenticated:true})),raw=record(p.frames),result:Record<string,RankingFrame>={}
   for(const uid of ids){const item=raw[String(uid)];if(!item)continue;const f=record(item)
    const bounded=(value:unknown,min:number,max:number)=>{if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw contractError();return value}
    result[String(uid)]={imageUrl:str(f.imageUrl),avatarScale:bounded(f.avatarScale,.3,2),frameScale:bounded(f.frameScale,.5,2),avatarOffsetX:bounded(f.avatarOffsetX,-50,50),avatarOffsetY:bounded(f.avatarOffsetY,-50,50)}
   }return result
  },
 }
}
export const angelGiftRankingApi=createAngelGiftRankingApi()
