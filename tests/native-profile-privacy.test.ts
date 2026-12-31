import test from 'node:test'
import assert from 'node:assert/strict'
import {PRIVACY_KEYS,normalizeNativePrivacy} from '../src/lib/native-profile-privacy'
test('only real deployed privacy keys and visibility windows are accepted; no fabricated default or favorites option',()=>{
 const settings={...Object.fromEntries(PRIVACY_KEYS.map(key=>[key,true])),hideSocialConnections:false,profilePostWindow:'THREE_DAYS',profileCheckInMessageWindow:'ONLY_ME'}
 assert.deepEqual(normalizeNativePrivacy(settings),settings)
 assert.throws(()=>normalizeNativePrivacy({showFavorites:true}))
 assert.throws(()=>normalizeNativePrivacy({...settings,hideSocialConnections:undefined}))
 assert.throws(()=>normalizeNativePrivacy({...settings,profilePostWindow:'PUBLIC'}))
 assert.throws(()=>normalizeNativePrivacy({...settings,profileCheckInMessageWindow:'ONE_MONTH'}))
 const output=normalizeNativePrivacy({...settings,showFavorites:true})
 assert.equal('showFavorites' in output,false)
})
