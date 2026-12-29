import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { decodeOwnedStudioDraft,ownedStudioDraftName,studioThumbnailSource,requireStudioSession,ownedStudioReferenceUri,ownedStudioReferenceName } from '../src/features/beethoven/core/studio-ownership'
const read=(path:string)=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('studio drafts require an existing validated owner and never adopt legacy data',()=>{
 const draft={id:'native-beethoven-abc',title:'fixture',data:{},updatedAt:'2026-12-30T00:00:00Z'}
 assert.equal(ownedStudioDraftName('owner-a'),'beethoven-draft-v2-owner-a.json');assert.equal(ownedStudioDraftName('../owner-b'),null);assert.equal(ownedStudioDraftName(null),null)
 assert.equal(decodeOwnedStudioDraft(draft,'owner-a'),null);assert.equal(decodeOwnedStudioDraft({...draft,ownerId:'owner-a',version:2},'owner-b'),null);assert.deepEqual(decodeOwnedStudioDraft({...draft,ownerId:'owner-a',version:2},'owner-a'),draft)
 const code=read('src/features/beethoven/core/local-draft.ts');assert.match(code,/new File\(Paths.document,legacyName\)\.exists/);assert.doesNotMatch(code,/legacyName\)[\s\S]{0,80}\.delete\(/)
})
test('protected studio thumbnail only authenticates the exact first-party owner route and scopes cache by session',()=>{
 const digest='a'.repeat(64),base='https://ecfc.fans',path='/api/studio/projects/project-a/thumbnail?v='+digest
 const a=studioThumbnailSource(path,'project-a',base,'scope-a','token-a',{'X-ECFC-Client':'android'}),b=studioThumbnailSource(path,'project-a',base,'scope-b','token-b')
 assert.equal(a?.headers?.Authorization,'Bearer token-a');assert.equal(b?.headers?.Authorization,'Bearer token-b');assert.notEqual(a?.uri,b?.uri)
 assert.equal(studioThumbnailSource('https://foreign.invalid'+path,'project-a',base,'scope-a','token-a'),null)
 assert.equal(studioThumbnailSource(path,'project-b',base,'scope-a','token-a'),null);assert.equal(studioThumbnailSource(path,'project-a',base,'scope-a',null),null)
 assert.deepEqual(studioThumbnailSource('https://media.ecfc.fans/public.png','project-a',base,'scope-a','token-a'),{uri:'https://media.ecfc.fans/public.png'})
})
test('cloud save preserves client project ID for retry and validates session before and after reference upload',()=>{
 assert.throws(()=>requireStudioSession(()=>false));assert.doesNotThrow(()=>requireStudioSession(()=>true))
 const save=read('src/features/beethoven/core/save-project.ts');assert.match(save,/projectId:input.projectId/);assert.match(save,/requireStudioSession\(input.current\)[\s\S]*uploadReferenceToExistingUploader\(reference.imageUrl,input.ownerId,input.current\)[\s\S]*requireStudioSession\(input.current\)/);assert.match(save,/result.project\?\.id!==input.projectId/)
 const prep=read('app/beethoven/prepare.tsx');assert.match(prep,/native-beethoven-' \+ randomUUID\(\)/)
})

test('local reference images also belong to the requesting account and cannot escape app documents',()=>{const root='file:///data/app/files/';const a=ownedStudioReferenceName('owner-a','00000000-0000-0000-0000-000000000000');assert.equal(ownedStudioReferenceUri(root+a,root,'owner-a'),true);assert.equal(ownedStudioReferenceUri(root+a,root,'owner-b'),false);assert.equal(ownedStudioReferenceUri('file:///sdcard/'+a,root,'owner-a'),false);assert.equal(ownedStudioReferenceUri(root+'../'+a,root,'owner-a'),false)})
