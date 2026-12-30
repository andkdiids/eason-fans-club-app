import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeOwnedStickerPicker, stickersApi } from '@/src/api/stickers'
import { apiClient } from '@/src/api/client'
import { repliesApi } from '@/src/api/replies'

test('owned picker ignores unowned search and recent entries, validates matching pack and deduplicates stickers', async () => {
  const raw={success:true,packs:[{id:'owned',name:'已添加',type:'GIF'},{id:'empty',name:'空包'}],stickersByPack:{
    owned:[{id:'good',name:'真实表情',url:'/cos/sticker.gif',type:'GIF',packId:'owned'},{id:'good',url:'/cos/x',packId:'owned'},{id:'foreign',url:'/cos/other',packId:'other'}],
    other:[{id:'external',url:'/cos/ext',packId:'other'}]
  },searchIndex:[{id:'external'}],recent:[{id:'unowned'}],systemEmojis:['🙂','❤️','🙂',7]}
  const normalized=normalizeOwnedStickerPicker(raw)
  assert.deepEqual(Object.keys(normalized.stickersByPack),['owned','empty'])
  assert.deepEqual(normalized.stickersByPack.owned,[{id:'good',name:'真实表情',url:'/cos/sticker.gif',type:'GIF',packId:'owned'}])
  assert.equal(normalized.packs[0].stickerCount,1)
  assert.deepEqual(normalized.systemEmojis,['🙂','❤️'])
  const calls:unknown[][]=[]
  const fake={get:async(path:string,opts:unknown,parse:(payload:unknown)=>unknown)=>{calls.push([path,opts]);return parse(raw)}} as unknown as typeof apiClient
  await stickersApi.picker(fake)
  assert.deepEqual(calls,[['/api/stickers/center?mode=picker',{authenticated:true}]])
})

test('sticker comment sends actual stickerId, preserves nested reply and voice payload compatibility', async () => {
  const original=apiClient.post
  const calls:unknown[][]=[]
  apiClient.post=(async(path:string,body:unknown,options:unknown)=>{calls.push([path,body,options]);return{success:true}}) as typeof apiClient.post
  try{
    await repliesApi.create('post','', 'reply',undefined,'sticker')
    await repliesApi.create('post','hello', undefined,'voice')
  } finally { apiClient.post=original }
  assert.deepEqual(calls,[
    ['/api/posts/post/replies',{content:'',parentId:'reply',stickerId:'sticker'},{authenticated:true}],
    ['/api/posts/post/replies',{content:'hello',voiceResourceId:'voice'},{authenticated:true}],
  ])
})
