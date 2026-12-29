import test from 'node:test'
import assert from 'node:assert/strict'
import { buildContactDirectory, contactDisplayName, getContactInitial, contactIndexAtPosition, CONTACT_INDEX_LETTERS, CONTACT_ROW_HEIGHT, CONTACT_SECTION_HEIGHT, isCompleteContactDirectory } from '../src/lib/contact-directory'
import { filterContactFriends } from '../src/lib/contact-search'

const friend = (id: string, name: string, uid: number, displayName?: string) => ({ id, nickname: name, uid, displayName })

test('real pinyin initial handles simplified/traditional and deterministic # fallback', () => {
  for (const [name, expected] of [['陳奕迅', 'C'], ['陈奕迅', 'C'], ['張', 'Z'], ['张', 'Z'], ['阿润', 'A'], ['周友', 'Z'], ['Émilie', 'E'], ['Ａlpha', 'A'], ['  Zero', 'Z'], ['007', '#'], ['🐈', '#'], ['あ', '#'], ['', '#']]) {
    assert.equal(getContactInitial(name), expected, name)
  }
  assert.equal(contactDisplayName(friend('one','public',1,'  陳朋友  ')), '陳朋友')
})

test('full 433-friend directory covers every UID once, sorts real pinyin and exact section offsets', () => {
  const original = Array.from({length: 431}, (_, i) => friend('f'+i,'重友 '+i,i+1))
    .concat([friend('last-alpha','Alice',900), friend('last-number','9Cat',901)])
  const result = buildContactDirectory(original, 'az')
  assert.equal(result.rows.filter(row => row.kind === 'friend').length, 433)
  assert.equal(result.targets.get('A'), 0)
  assert.equal(result.targets.size, 3)
  for (const [i,row] of result.rows.entries()) {
    if (i) assert.equal(row.offset, result.rows[i-1].offset + result.rows[i-1].height)
    if (row.kind === 'section') {
      assert.equal(row.offset, result.targets.get(row.letter))
      assert.equal(row.height, CONTACT_SECTION_HEIGHT)
      assert.equal(result.rows[i+1].kind, 'friend')
    } else assert.equal(row.height, CONTACT_ROW_HEIGHT)
  }
  assert.equal(result.rows.at(-1)?.key, 'friend:last-number')
  assert.equal(original[0].id, 'f0')
})

test('filtered and grouped list never offers an offset for absent sections; recent order unchanged', () => {
  const input = [friend('z','周友',8), friend('a','阿润',1), friend('n','3cat',11), friend('x','郑',19,'Alice')]
  const filtered = filterContactFriends(input, '00008')
  const scope = buildContactDirectory(filtered, 'az')
  assert.deepEqual([...scope.targets], [['Z',0]])
  assert.equal(scope.targets.has('A'), false)
  assert.equal(scope.targets.has('#'), false)
  const recent = buildContactDirectory(input,'server')
  assert.equal(recent.targets.size,0)
  assert.deepEqual(recent.rows.map(r => r.key), ['friend:z','friend:a','friend:n','friend:x'])
  const indexed=buildContactDirectory(input,'az')
  assert.deepEqual([...indexed.targets.keys()],['A','Z','#'])
})

test('index touch positions map to A-Z/# including exact bottom and invalid gestures', () => {
  const h=405
  for(const [i,letter] of CONTACT_INDEX_LETTERS.entries()) assert.equal(contactIndexAtPosition((i+.5)*h/27,h),letter)
  assert.equal(contactIndexAtPosition(0,h),'A')
  assert.equal(contactIndexAtPosition(h,h),'#')
  assert.equal(contactIndexAtPosition(h+1,h),null)
  assert.equal(contactIndexAtPosition(-1,h),null)
  assert.equal(contactIndexAtPosition(0,0),null)
  assert.equal(contactIndexAtPosition(NaN,h),null)
})

test('incomplete or duplicate snapshots never become a false complete index', () => {
  const friends=[friend('1','C',1),friend('2','D',2)]
  assert.equal(isCompleteContactDirectory({friends,total:2,page:1,hasMore:false}),true)
  assert.equal(isCompleteContactDirectory({friends,total:4,page:1,hasMore:true}),false)
  assert.equal(isCompleteContactDirectory({friends,total:2,page:2,hasMore:false}),false)
  assert.equal(isCompleteContactDirectory({friends:[friends[0],friends[0]],total:2,page:1,hasMore:false}),false)
  assert.equal(isCompleteContactDirectory({friends:[],total:0,page:1,hasMore:false}),true)
})

test('native directory requests real authenticated group scope, not public user search', async () => {
  const { phase4Api } = await import('../src/api/phase4')
  let actual: {path:string;auth:unknown} | undefined
  const api = { get: async <T>(path:string, options:unknown) => {
    actual={path, auth:options}
    return {friends:[],groups:[],ungroupedCount:0,page:1,total:0,friendTotal:0,hasMore:false} as T
  } }
  await phase4Api.friendsDirectory('__ungrouped__',api)
  assert.deepEqual(actual,{path:'/api/friends/list?directory=1&groupId=__ungrouped__',auth:{authenticated:true}})
  await phase4Api.friendsDirectory(null,api)
  assert.deepEqual(actual,{path:'/api/friends/list?directory=1',auth:{authenticated:true}})
})
