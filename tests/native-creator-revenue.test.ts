import assert from 'node:assert/strict'
import test from 'node:test'
import { createCreatorRevenueApi,parseCreatorRevenue } from '../src/api/creator-revenue'
import type { ApiClient } from '../src/api/client'
const fixture={month:'2026-12',page:1,count:0,pageSize:30,productPage:1,productCount:0,productPageSize:30,settlementPage:1,settlementCount:0,
summary:{effective:'0.000',cap:'1874.000',remaining:'1874.000',theoretical:'0.000',excluded:'0.000',thisWeekPending:'0.000',totalPending:'0.000',lifetimePaid:'0',carry:'0.000',sales:0,renewals:0,listedCount:0},
actual:{monthPaid:'0',monthCommissionPaid:'0',monthSalaryPaid:0,validWorks:0,weeklySalaryActive:false,weeklySalaryTierPoints:0,nextTier:{additionalWorks:1,points:27},nextPayoutAt:null,salaryRows:[]},products:[],entries:[],settlements:[]}
test('creator revenue preserves exact money strings and disabled salary',()=>{
 const data=parseCreatorRevenue(fixture);assert.equal(data.summary.cap,'1874.000');assert.equal(data.actual.weeklySalaryActive,false);assert.equal(data.actual.monthPaid,'0');assert.throws(()=>parseCreatorRevenue({...fixture,summary:{...fixture.summary,cap:1874}}));assert.throws(()=>parseCreatorRevenue({...fixture,summary:{...fixture.summary,cap:'-1'}}));assert.throws(()=>parseCreatorRevenue({...fixture,products:Array(31).fill({})}))
})
test('creator revenue reads only authenticated owner route and pagination',async()=>{
 const calls:unknown[][]=[];const fetcher=createCreatorRevenueApi({get:async(...args:unknown[])=>{calls.push(args);return fixture}} as unknown as Pick<ApiClient,'get'>)
 await fetcher({month:'2026-12',page:2,productPage:3,settlementPage:4})
 assert.deepEqual(calls,[['/api/studio/frame-revenue?page=2&productPage=3&settlementPage=4&month=2026-12',{authenticated:true}]])
 assert.throws(()=>fetcher({month:'2026-99',page:1,productPage:1,settlementPage:1}))
})