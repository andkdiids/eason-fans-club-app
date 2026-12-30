import test from 'node:test'
import assert from 'node:assert/strict'
import { packComposerMedia,unpackComposerMedia } from '../src/lib/native-composer-media'
const id='12345678-1234-4234-8234-123456789abc',other='01234567-0123-4123-8123-012345678abc'
test('mixed video and static/live image references preserve order without misusing video URI',()=>{
 const items=[{kind:'video' as const,id},{kind:'image' as const,url:'https://ecfc.fans/media/one.webp'},{kind:'video' as const,id:other},{kind:'image' as const,url:'live-photo:fixture'},{kind:'image' as const,url:'https://ecfc.fans/media/one.webp'}]
 const payload=packComposerMedia(items,true);assert.deepEqual(payload,{imageUrls:[items[1].url,items[3].url,items[4].url],videoAssetIds:[id,other],mediaOrder:{version:1,kinds:'VIVII'}});assert.deepEqual(unpackComposerMedia(payload),items)
 assert.throws(()=>packComposerMedia(items,false),/NATIVE_VIDEO_DISABLED/)
 assert.deepEqual(packComposerMedia([{kind:'image',url:'a'}],false),{imageUrls:['a']})
 assert.deepEqual(packComposerMedia([{kind:'image',url:'a'}],true),{imageUrls:['a'],videoAssetIds:[],mediaOrder:{version:1,kinds:'I'}})
})
test('legacy absent order is deterministic, malformed order and duplicate video IDs fail closed',()=>{
 assert.deepEqual(unpackComposerMedia({imageUrls:['a'],videoAssetIds:[id]}),[{kind:'image',url:'a'},{kind:'video',id}]);assert.throws(()=>unpackComposerMedia({imageUrls:['a'],videoAssetIds:[id],mediaOrder:{version:1,kinds:'VV'}}));assert.throws(()=>packComposerMedia([{kind:'video',id},{kind:'video',id}],true));assert.throws(()=>unpackComposerMedia({imageUrls:['a'],videoAssetIds:['https://example.test/video.mp4']}))
})
