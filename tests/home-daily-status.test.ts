import assert from 'node:assert/strict'
import test from 'node:test'
import {homeDailyStatusLabels} from '../src/lib/home-daily-status'
test('Home does not display a count before check-in or assume an unknown claim', () => {
  assert.deepEqual(homeDailyStatusLabels(null,null),{checkin:'—',prescription:'—'})
  assert.deepEqual(homeDailyStatusLabels({checkedToday:false,todayCount:530},{hasDrawn:false,draw:null}),{checkin:'未挂号',prescription:'待领取'})
  assert.deepEqual(homeDailyStatusLabels({checkedToday:true,todayCount:1530},{hasDrawn:true,draw:{points:18} as never}),{checkin:'1,530',prescription:'+18'})
  assert.deepEqual(homeDailyStatusLabels({checkedToday:true,todayCount:NaN},{hasDrawn:true,draw:null}),{checkin:'—',prescription:'已领取'})
})
