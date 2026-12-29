import type { RankingSummary } from '@/src/api/angel-gift-ranking'

export type RankingEntryResult = {key:string;state:'ready';counts:RankingSummary}|{key:string;state:'disabled'|'error'}

/** Never leak prior account/campaign counts, invent zeroes, or hide an enabled entry on a transport failure. */
export function rankingEntryView(key:string,result:RankingEntryResult|null):{visible:boolean;subtitle:string}{
  if(!key)return {visible:false,subtitle:''}
  if(!result||result.key!==key)return {visible:true,subtitle:'正在讀取…'}
  if(result.state==='disabled')return {visible:false,subtitle:''}
  if(result.state==='error')return {visible:true,subtitle:'暫時未能讀取 · 點擊查看'}
  if(result.state==='ready')return {visible:true,subtitle:`本期${result.counts.periodDraws}次 · 累計${result.counts.lifetimeDraws}次`}
  return {visible:true,subtitle:'正在讀取…'}
}
