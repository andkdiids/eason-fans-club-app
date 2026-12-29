import assert from 'node:assert/strict'
import test from 'node:test'
import { isPrivateReviewMediaCandidate, protectedReviewImageUrl, isReviewImageBytes } from '../src/lib/private-review-media'
const base='https://ecfc.fans'
test('review bearer only precise configured HTTPS origin and correlated immutable media',()=>{
  const frame='/api/studio/frame-assets/asset_1'
  assert.equal(protectedReviewImageUrl(frame,base,'asset_1'),base+frame)
  assert.equal(protectedReviewImageUrl(base+frame,base,'asset_1'),base+frame)
  for(const url of ['https://other.example'+frame,'http://ecfc.fans'+frame,'https://user@ecfc.fans'+frame,base+frame+'?q=1',base+frame+'#x',base+frame+'/other',base+'/api/studio/frame-assets/%61sset_1']) assert.equal(protectedReviewImageUrl(url,base,'asset_1'),null)
  assert.equal(protectedReviewImageUrl(frame,base,'other'),null)
  assert.equal(protectedReviewImageUrl(frame,'http://ecfc.fans','asset_1'),null)
  const thumb='/api/studio/projects/project_1/thumbnail?v='+ 'a'.repeat(64)
  assert.equal(protectedReviewImageUrl(thumb,base,'project_1:thumbnail'),base+thumb)
  assert.equal(protectedReviewImageUrl(thumb+'&extra=1',base,'project_1:thumbnail'),null)
  assert.equal(protectedReviewImageUrl(thumb,base,'unrelated:thumbnail'),null)
  assert.equal(isPrivateReviewMediaCandidate('https://other.example'+frame),true)
  assert.equal(isPrivateReviewMediaCandidate('https://media.ecfc.fans/a.png'),false)
})
test('private image byte signatures cannot be substituted with HTML or video',()=>{
  assert.equal(isReviewImageBytes(Uint8Array.from([137,80,78,71,13,10,26,10]),'image/png'),true)
  assert.equal(isReviewImageBytes(Uint8Array.from([255,216,255]),'image/jpeg'),true)
  assert.equal(isReviewImageBytes(Uint8Array.from([82,73,70,70,0,0,0,0,87,69,66,80]),'image/webp'),true)
  assert.equal(isReviewImageBytes(new TextEncoder().encode('<html>401</html>'),'image/png'),false)
})
