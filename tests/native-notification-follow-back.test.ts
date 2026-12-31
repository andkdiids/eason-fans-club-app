import assert from 'node:assert/strict'
import test from 'node:test'
import {notificationFollowActor,followReceiptRelation,withNotificationActorRelation} from '../src/lib/notification-follow-back'
import type {AppNotification} from '../src/types/notification'
const item={id:'n1',source:'personal',type:'FOLLOW',actorUid:22,actorProfile:{id:'actor-id',uid:22,quickRelation:'FOLLOW_BACK'}} as AppNotification
test('fast return uses only the server projection with exact actor id and UID; no guessed or blocked relations',()=>{
 assert.deepEqual(notificationFollowActor(item,'viewer'),{id:'actor-id',uid:22,relation:'FOLLOW_BACK'})
 for(const bad of [{...item,actorUid:23},{...item,actorUnavailable:true},{...item,source:'system'},{...item,type:'LIKE'},{...item,actorProfile:null},{...item,actorProfile:{id:'actor-id',uid:22,quickRelation:undefined}}])assert.equal(notificationFollowActor(bad as AppNotification,'viewer'),null)
 assert.equal(notificationFollowActor(item,'actor-id'),null)
 assert.equal(notificationFollowActor(item,undefined),null)
 assert.equal(followReceiptRelation({followed:true,relation:'MUTUAL'}),'MUTUAL')
 assert.equal(followReceiptRelation({followed:true,relation:'FOLLOWING'}),'FOLLOWING')
 assert.equal(followReceiptRelation({followed:true}),null)
 assert.equal(followReceiptRelation({followed:false,relation:'MUTUAL'}),null)
 const confirmed=withNotificationActorRelation(item,'actor-id',22,'MUTUAL')
 assert.equal(confirmed.actorProfile?.quickRelation,'MUTUAL')
 assert.equal(withNotificationActorRelation(item,'other',22,'MUTUAL'),item)
 assert.equal(withNotificationActorRelation(item,'actor-id',23,'MUTUAL'),item)
})
