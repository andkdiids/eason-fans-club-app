import test from 'node:test'
import assert from 'node:assert/strict'
import { ContactSessionCache } from '../src/lib/contact-session-cache'
test('last authorized contacts snapshot avoids entry flash but no stale account or group cache is reusable across identity',()=>{const cache=new ContactSessionCache<string[]>();cache.set('ownerA:1',null,['a']);cache.set('ownerA:1','group',['groupA']);assert.deepEqual(cache.get('ownerA:1',null),['a']);assert.deepEqual(cache.get('ownerA:1','group'),['groupA']);assert.equal(cache.get('ownerB:1',null),undefined);assert.equal(cache.get('ownerA:1','group'),undefined);cache.set('ownerA:2',null,['a2']);cache.clear('ownerA:2');assert.equal(cache.get('ownerA:2',null),undefined)})
