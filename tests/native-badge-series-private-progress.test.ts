import assert from 'node:assert/strict'
import test from 'node:test'
import { badgeSeriesProgressUi,badgeSeriesProgressLabel } from '../src/lib/badge-series-progress'
const visible={collected:9,total:9,percentage:99,completed:false}
test('undisclosed targets never show a fake denominator, 99% or 100%',()=>{
 for(const p of [visible,{...visible,percentage:100},{...visible,displayPercentage:null,completionState:'INCOMPLETE_UNDISCLOSED' as const}]){const ui=badgeSeriesProgressUi(p);assert.deepEqual(ui,{summary:'已获得 9 枚',status:'尚未集齊',percentage:null,complete:false});assert.doesNotMatch(badgeSeriesProgressLabel(p),/99%|100%|9\s*\/\s*9/)}
})
test('authoritative complete and ordinary incomplete preserve actual proportions',()=>{
 assert.deepEqual(badgeSeriesProgressUi({collected:10,total:10,percentage:100,completed:true,displayPercentage:100,completionState:'COMPLETE'}),{summary:'10 / 10',status:'已集齊',percentage:100,complete:true})
 assert.deepEqual(badgeSeriesProgressUi({collected:4,total:9,percentage:44,completed:false,displayPercentage:44,completionState:'INCOMPLETE'}),{summary:'4 / 9',status:'44%',percentage:44,complete:false})
})
test('visitor-visible subset and no targets do not imply completion',()=>{
 assert.deepEqual(badgeSeriesProgressUi({...visible,completionState:'VISITOR_VISIBLE_ONLY',displayPercentage:null}),{summary:'已公开 9 枚',status:'仅展示可见收藏',percentage:null,complete:false})
 assert.deepEqual(badgeSeriesProgressUi({collected:0,total:0,percentage:0,completed:false,completionState:'NO_TARGETS',displayPercentage:null}),{summary:'暂无收藏目标',status:'',percentage:null,complete:false})
})
