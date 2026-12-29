import { ApiError, apiClient, type ApiClient } from '@/src/api/client'
const invalid=()=>new ApiError(502,'API_CONTRACT_ERROR','收益資料暫時無法讀取')
const row=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>}
const str=(v:unknown)=>{if(typeof v!=='string')throw invalid();return v}
const decimal=(v:unknown)=>{const s=str(v);if(!/^\d+(?:\.\d{1,3})?$/.test(s))throw invalid();return s}
const integer=(v:unknown)=>{if(!Number.isSafeInteger(v)||Number(v)<0)throw invalid();return v as number}
const bool=(v:unknown)=>{if(typeof v!=='boolean')throw invalid();return v}
const list=<T>(v:unknown,parse:(entry:unknown)=>T,max=30)=>{if(!Array.isArray(v)||v.length>max)throw invalid();return v.map(parse)}
const stamp=(v:unknown)=>{const s=str(v);if(!Number.isFinite(Date.parse(s)))throw invalid();return s}
const month=(v:unknown)=>{const s=str(v);if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(s))throw invalid();return s}
export function parseCreatorRevenue(value:unknown){
  const p=row(value),s=row(p.summary),a=row(p.actual)
  return {month:month(p.month),page:integer(p.page),count:integer(p.count),pageSize:integer(p.pageSize),productPage:integer(p.productPage),productCount:integer(p.productCount),productPageSize:integer(p.productPageSize),settlementPage:integer(p.settlementPage),settlementCount:integer(p.settlementCount),
    summary:{effective:decimal(s.effective),cap:decimal(s.cap),remaining:decimal(s.remaining),theoretical:decimal(s.theoretical),excluded:decimal(s.excluded),thisWeekPending:decimal(s.thisWeekPending),totalPending:decimal(s.totalPending),lifetimePaid:decimal(s.lifetimePaid),carry:decimal(s.carry),sales:integer(s.sales),renewals:integer(s.renewals),listedCount:integer(s.listedCount)},
    actual:{monthPaid:decimal(a.monthPaid),monthCommissionPaid:decimal(a.monthCommissionPaid),monthSalaryPaid:integer(a.monthSalaryPaid),validWorks:integer(a.validWorks),weeklySalaryActive:bool(a.weeklySalaryActive),weeklySalaryTierPoints:integer(a.weeklySalaryTierPoints),nextTier:a.nextTier===null?null:(()=>{const n=row(a.nextTier);return {additionalWorks:integer(n.additionalWorks),points:integer(n.points)}})(),nextPayoutAt:a.nextPayoutAt===null?null:stamp(a.nextPayoutAt),salaryRows:list(a.salaryRows,v=>{const n=row(v);return {id:str(n.id),weekStart:stamp(n.weekStart),weekEnd:stamp(n.weekEnd),eligibleProjectCount:integer(n.eligibleProjectCount),theoreticalPoints:integer(n.theoreticalPoints),paidPoints:integer(n.paidPoints),excludedPoints:integer(n.excludedPoints),settledAt:stamp(n.settledAt),paid:typeof n.pointLogId==='string'&&n.pointLogId.length>0}},12)},
    products:list(p.products,v=>{const n=row(v);return {id:str(n.id),name:str(n.name),imageUrl:str(n.imageUrl),listed:bool(n.listed),sales:integer(n.sales),renewals:integer(n.renewals),monthExchanges:integer(n.monthExchanges),monthCommission:decimal(n.monthCommission),lifetimeCommission:decimal(n.lifetimeCommission)}}),
    entries:list(p.entries,v=>{const n=row(v);return {id:str(n.id),name:str(n.name),earnedAt:stamp(n.earnedAt),amount:integer(n.amount),durationDays:integer(n.durationDays),renewal:bool(n.renewal),effective:decimal(n.effective),excluded:decimal(n.excluded),status:str(n.status)}}),
    settlements:list(p.settlements,v=>{const n=row(v);return {id:str(n.id),weekStart:stamp(n.weekStart),weekEnd:stamp(n.weekEnd),status:str(n.status),sales:integer(n.sales),effective:decimal(n.effective),paid:integer(n.paid),carryAfter:decimal(n.carryAfter)}})}
}
export type CreatorRevenue=ReturnType<typeof parseCreatorRevenue>
export function createCreatorRevenueApi(client:Pick<ApiClient,'get'>=apiClient){
  return (input:{month?:string;page:number;productPage:number;settlementPage:number})=>{
    const qs=new URLSearchParams({page:String(input.page),productPage:String(input.productPage),settlementPage:String(input.settlementPage)})
    if(input.month)qs.set('month',month(input.month))
    return client.get<unknown>('/api/studio/frame-revenue?'+qs,{authenticated:true}).then(parseCreatorRevenue)
  }
}
export const getCreatorRevenue=createCreatorRevenueApi()