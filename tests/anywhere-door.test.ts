import assert from 'node:assert/strict'
import test from 'node:test'
import { AnywhereDoorStore, type DoorApi } from '../src/lib/anywhere-door-store'
import { doorCommentLengthIsExact, doorCommentLength, doorMediaUrl, parseDoorPage, parseDoorDetail, type DoorDetail, type DoorPost } from '../src/lib/anywhere-door'
import { resolveNotificationRoute } from '../src/lib/notification-route'
import type { AppNotification } from '../src/types/notification'

const post = (id = 'p'): DoorPost => ({ id, authorUsername: 'source', authorAvatarUrl: null, caption: '动态', publishedAt: '2026-12-01T00:00:00Z', media: [], mediaType: 'TEXT', likeCount: 0, commentCount: 0, viewerLiked: false })
const detail = (id = 'p'): DoorDetail => ({ ...post(id), comments: [], commentsNextCursor: null })
function setup(overrides: Partial<DoorApi> = {}) {
  const api: DoorApi = { feed: async () => ({ items: [post()], nextCursor: null }), detail: async () => detail(), comments: async () => ({ comments: [], nextCursor: null, replyCount: 0 }), like: async (_id, liked) => ({ liked, likeCount: liked ? 1 : 0 }), comment: async () => ({}), remove: async () => ({}), ...overrides }
  return new AnywhereDoorStore(api, 'user')
}
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r }); return { promise, resolve } }

test('feed uses server cursor, deduplicates pages and retains native back state', async () => {
  const cursors: (string | null | undefined)[] = []
  const s = setup({ feed: async cursor => { cursors.push(cursor); return cursor ? { items: [post('p'), post('q')], nextCursor: null } : { items: [post()], nextCursor: 'opaque' } } })
  await s.feed(true); await s.feed(); await s.feed()
  assert.deepEqual(cursors, [null, 'opaque']); assert.deepEqual(s.snapshot().items.map(p => p.id), ['p','q'])
})
test('late pagination cannot overwrite a newer refresh', async () => {
  const pending = deferred<{ items: DoorPost[]; nextCursor: null }>()
  let calls = 0
  const s = setup({ feed: async cursor => cursor ? pending.promise : { items: [post(++calls === 1 ? 'old' : 'new')], nextCursor: 'next' } })
  await s.feed(true); const page = s.feed(); await s.feed(true); pending.resolve({ items: [post('stale')], nextCursor: null }); await page
  assert.deepEqual(s.snapshot().items.map(p => p.id), ['new'])
})
test('rapid likes serialize one desired-state request and update both caches', async () => {
  const pending = deferred<{ liked: boolean; likeCount: number }>(); let calls = 0
  const s = setup({ like: async (_id, liked) => { calls++; assert.equal(liked, true); return pending.promise } })
  await s.feed(true); await s.detail('p'); const one = s.like('p'); await s.like('p'); pending.resolve({ liked: true, likeCount: 1 }); await one
  assert.equal(calls, 1); assert.equal(s.snapshot().items[0].viewerLiked, true); assert.equal(s.snapshot().details.p.likeCount, 1)
})

test('lost like acknowledgement reconciles the committed target without offering a reversing retry', async () => {
  let committed=false,calls=0
  const s=setup({like:async()=>{calls++;committed=true;throw Error('response lost')},detail:async()=>({...detail(),viewerLiked:committed,likeCount:committed?1:0})})
  await s.feed(true);await s.like('p')
  assert.equal(calls,1);assert.equal(s.snapshot().items[0].viewerLiked,true)
  assert.equal(s.snapshot().errors['like:p'],'');assert.equal(s.snapshot().details.p.viewerLiked,true)
})

test('preview hydration avoids per-post detail reads and refresh invalidates stale previews',async()=>{
  let reads=0,body='旧评论'
  const c=()=>({id:'c',content:body,createdAt:'2026-12-01T00:00:00Z',author:{id:'user',nickname:'院友'},canDelete:true,replies:[],replyCount:0,repliesNextCursor:null})
  const s=setup({feed:async()=>({items:[{...post(),commentsPreview:[c()],commentsPreviewNextCursor:'next'}],nextCursor:null}),detail:async()=>{reads++;return detail()}})
  await s.feed(true);assert.equal(s.snapshot().details.p.comments[0].content,'旧评论');assert.equal(reads,0)
  body='刷新后的评论';await s.feed(true);assert.equal(s.snapshot().details.p.comments[0].content,body)
  assert.equal(s.snapshot().details.p.commentsNextCursor,'next')
})
test('lost like response retries the same desired state, never toggles it back', async () => {
  const intents: boolean[] = []; let count = 0
  const s = setup({ like: async (_id, liked) => { intents.push(liked); if (++count === 1) throw Error('connection lost'); return { liked, likeCount: 1 } } })
  await s.feed(true); await s.like('p'); await s.like('p')
  assert.deepEqual(intents, [true, true]); assert.equal(s.snapshot().items[0].likeCount, 1)
})
test('stale detail response cannot undo a committed like', async () => {
  const pending = deferred<DoorDetail>(); const s = setup({ detail: () => pending.promise })
  await s.feed(true); const read = s.detail('p'); await s.like('p'); pending.resolve(detail()); await read
  assert.equal(s.snapshot().items[0].viewerLiked, true)
  assert.equal(s.snapshot().details.p.viewerLiked, true)
})
test('duplicate refresh does not invalidate the only in-flight result',async()=>{
  const pending=deferred<{items:DoorPost[];nextCursor:null}>();let reads=0
  const s=setup({feed:()=>{reads++;return pending.promise}});const one=s.feed(true);await s.feed(true);pending.resolve({items:[post()],nextCursor:null});await one
  assert.equal(reads,1);assert.equal(s.snapshot().loaded,true)
})
test('post writes are serialized across like and comment actions',async()=>{
  const pending=deferred<{liked:boolean;likeCount:number}>();let comments=0
  const s=setup({like:()=>pending.promise,comment:async()=>{comments++}});await s.feed(true);const like=s.like('p');await s.submit('p','text');pending.resolve({liked:true,likeCount:1});await like
  assert.equal(comments,0);assert.equal(s.snapshot().busy['write:p'],false)
})
test('commit acknowledgement clears composer even when follow-up read fails', async () => {
  let created = 0, cleared = 0
  const s = setup({ comment: async () => { created++ }, detail: async () => { throw Error('read offline') } })
  await s.submit('p', 'text', undefined, () => { cleared++ })
  assert.equal(created, 1); assert.equal(cleared, 1); assert.equal(s.snapshot().busy['submit:p'], false)
  assert.equal(s.snapshot().errors['submit:p'], 'read offline')
})
test('account disposal ignores in-flight data and composer callbacks', async () => {
  const pending = deferred<unknown>(); let cleared = false
  const s = setup({ comment: () => pending.promise }); const request = s.submit('p','text',undefined,()=>{cleared=true}); s.dispose(); pending.resolve({}); await request
  assert.equal(cleared,false); assert.equal(Object.keys(s.snapshot().details).length,0)
})
test('notification focus loads an off-page root and reply without changing cursor', async () => {
  const root = { id:'root', content:'parent', createdAt:'2026-12-01', author:{id:'u',nickname:'甲'}, canDelete:false, replies:[{id:'reply',content:'target',createdAt:'2026-12-02',author:{id:'v',nickname:'乙'},canDelete:false}], replyCount:30, repliesNextCursor:null }
  const s=setup({detail:async (_id,focus)=>{assert.equal(focus,'reply');return {...detail(),commentsNextCursor:'first-page',focusComment:root}}})
  await s.detail('p','reply'); assert.equal(s.snapshot().details.p.comments[0].replies[0].id,'reply'); assert.equal(s.snapshot().details.p.commentsNextCursor,'first-page')
})
test('401 clears cached private content rather than retaining another account data', async()=>{
  let fail=false;const s=setup({detail:async()=>{if(fail)throw Object.assign(Error('expired'),{status:401});return detail()}})
  await s.feed(true);await s.detail('p');fail=true;await s.detail('p');assert.deepEqual(s.snapshot().items,[]);assert.deepEqual(s.snapshot().details,{})
})
test('localized media rejects provider URLs, credential URLs and protocol tricks',()=>{
  const base='https://ecfc.fans';assert.equal(doorMediaUrl('/api/media/image',base),'https://ecfc.fans/api/media/image')
  assert.equal(doorMediaUrl('https://media.ecfc.fans/media/a.mp4',base),'https://media.ecfc.fans/media/a.mp4')
  for(const url of ['https://instagram.com/p/a','https://scontent.cdninstagram.com/a','//evil.test/a','javascript:alert(1)','https://user:password@ecfc.fans/a'])assert.equal(doorMediaUrl(url,base),null)
})
test('comment boundary follows graphemes including joined emoji',()=>{
  assert.equal(doorCommentLength('👨‍👩‍👧‍👦'.repeat(300)),300);assert.equal(doorCommentLength('字'.repeat(301)),301)
})
test('malformed successful responses become recoverable contract errors',()=>{
  assert.throws(()=>parseDoorPage({items:[{id:'p'}],nextCursor:null}))
  assert.throws(()=>parseDoorDetail({post:{...detail(),media:null}}))
  assert.equal(parseDoorPage({items:[post()],nextCursor:null}).items[0].id,'p')
})
test('existing reply notification resolves native post and exact comment anchor',()=>{
  const result=resolveNotificationRoute({type:'REPLY',targetUrl:'/anywhere-door/p#comment-sad_123'} as AppNotification)
  assert.deepEqual(result.route,{pathname:'/anywhere-door/[postId]',params:{postId:'p',comment:'sad_123'}})
  assert.equal(result.targetKind,'anywhere-door')
})

test('Hermes without Segmenter keeps detail usable and defers exact length enforcement to server', () => {
  const original = Object.getOwnPropertyDescriptor(Intl, 'Segmenter')
  try {
    Object.defineProperty(Intl, 'Segmenter', { configurable: true, value: undefined })
    assert.equal(doorCommentLengthIsExact(), false)
    assert.equal(doorCommentLength('中文'), 2)
    assert.ok(doorCommentLength('👨‍👩‍👧‍👦'.repeat(300)) > 300)
  } finally { if (original) Object.defineProperty(Intl, 'Segmenter', original) }
})
