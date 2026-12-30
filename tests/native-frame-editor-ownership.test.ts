import assert from 'node:assert/strict'
import test from 'node:test'
import { privateFrameAssetUrl,assertCreatorSession } from '../src/features/avatar-creator/ownership'
test('only exact first-party HTTPS asset id may receive session headers',()=>{
 assert.equal(privateFrameAssetUrl('https://ecfc.fans','abc-123'),'https://ecfc.fans/api/studio/frame-assets/abc-123')
 for(const bad of ['../secret','https://external.invalid','abc?x=1','abc/../../'])assert.equal(privateFrameAssetUrl('https://ecfc.fans',bad),null)
 for(const bad of ['http://ecfc.fans','https://user:pass@ecfc.fans','https://ecfc.fans/private','https://ecfc.fans/?x=1'])assert.equal(privateFrameAssetUrl(bad,'ok'),null)
 assert.throws(()=>assertCreatorSession(()=>false))
})