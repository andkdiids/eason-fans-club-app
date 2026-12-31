import assert from 'node:assert/strict'
import test from 'node:test'
import { publicImageCacheName, canStorePublicImage, isManagedCacheFile } from '../src/lib/public-image-cache-policy'
const owner='cuser123456789', uuid='a74b6703-2a77-4ce1-97f0-8afc49ff0307'
const avatar=`https://media.ecfc.fans/media/avatars/${owner}/${uuid}/avatar-sm.webp`
const post=`https://media.ecfc.fans/media/content/${owner}/${uuid}/card.webp`
test('shared static images require exact immutable first-party path and partition',()=>{
  assert.equal(publicImageCacheName(avatar,'avatar'),`${owner}_${uuid}_avatar-sm.webp`)
  assert.equal(publicImageCacheName(post,'browse'),`${owner}_${uuid}_card.webp`)
  for(const uri of [avatar,post+'?token=secret',post.replace('media.ecfc.fans','evil.test'),post.replace('card.webp','../../file.webp'),post.replace(uuid,'legacy'),`https://ecfc.fans/api/media/post-video/${uuid}/cover`])assert.equal(publicImageCacheName(uri,'browse'),null)
  assert.equal(publicImageCacheName(post,'avatar'),null)
  assert.equal(isManagedCacheFile(`${owner}_${uuid}_card.webp`),true)
  assert.equal(isManagedCacheFile('settings.json'),false)
  assert.equal(isManagedCacheFile('cache.db'),false)
})
test('protected, short-lived and unexpected response formats are never shared',()=>{
  assert.equal(canStorePublicImage('public, max-age=86400, immutable','image/webp'),true)
  for(const control of ['private, no-store','public, max-age=1800','public, immutable','public, max-age=86400, no-cache',''])assert.equal(canStorePublicImage(control,'image/webp'),false)
  assert.equal(canStorePublicImage('public,max-age=86400','audio/mpeg'),false)
})
