import type { BadgeSeriesCompletion } from '@/src/types/badges'

type Progress=Pick<BadgeSeriesCompletion,'collected'|'total'|'percentage'|'completed'|'displayPercentage'|'completionState'>
/** The server may intentionally withhold targets. Never invent a denominator or infer completion from visible ownership. */
export function badgeSeriesProgressUi(p:Progress){
 const count=Number.isSafeInteger(p.collected)&&p.collected>=0?p.collected:0
 const total=Number.isSafeInteger(p.total)&&p.total>=0?p.total:null
 if(p.completionState==='VISITOR_VISIBLE_ONLY')return {summary:`已公开 ${count} 枚`,status:'仅展示可见收藏',percentage:null,complete:false}
 if(p.completionState==='NO_TARGETS'||(total===0&&count===0&&!p.completed))return {summary:'暂无收藏目标',status:'',percentage:null,complete:false}
 const complete=p.completed===true&&(p.completionState===undefined||p.completionState==='COMPLETE')&&total!==null&&total>0&&count>=total&&p.displayPercentage!==null
 const value=p.displayPercentage===undefined?p.percentage:p.displayPercentage
 if(p.completionState==='INCOMPLETE_UNDISCLOSED'||value===null||(!complete&&((total!==null&&count>=total)||typeof value==='number'&&value>=100))||total===null||total===0||typeof value!=='number'||!Number.isFinite(value)||value<0||value>100)return {summary:`已获得 ${count} 枚`,status:'尚未集齊',percentage:null,complete:false}
 const percentage=complete?100:Math.max(0,Math.min(99,value))
 return {summary:`${count} / ${total}`,status:complete?'已集齊':`${percentage}%`,percentage,complete}
}
export function badgeSeriesProgressLabel(p:Progress){const ui=badgeSeriesProgressUi(p);return ui.status?`${ui.summary} · ${ui.status}`:ui.summary}
