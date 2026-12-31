import assert from 'node:assert/strict'
import test from 'node:test'
import { birthdayPatch, lunarBirthdayPatch, readLunarBirthdayEditor, genderPatch, readBirthdayEditor, readGender } from '../src/lib/native-profile-fields'

test('existing birthday fields are read-only unless explicitly authorized by server; unchanged saves never consume edit count',()=>{
 const configured=readBirthdayEditor({birthMonth:2,birthDay:29,canEditBirthdate:true,hasBirthdate:true,birthdayPublic:false})
 assert.deepEqual(birthdayPatch(configured,configured),{updates:{},requiresConfirmation:false})
 assert.deepEqual(birthdayPatch(configured,{...configured,month:'02',day:'29'}),{updates:{},requiresConfirmation:false})
 const locked=readBirthdayEditor({birthMonth:2,birthDay:29,canEditBirthdate:false,hasBirthdate:true,birthdayPublic:false})
 assert.throws(()=>birthdayPatch(locked,{...locked,day:'28'}))
 assert.deepEqual(birthdayPatch(locked,{...locked,public:true}),{updates:{birthdayPublic:true},requiresConfirmation:false})
 assert.throws(()=>birthdayPatch(configured,{...configured,month:'',day:''}))
 assert.throws(()=>birthdayPatch(configured,{...configured,month:'4',day:'31'}))
 assert.throws(()=>birthdayPatch(configured,{...configured,month:'2',day:'30'}))
 assert.deepEqual(birthdayPatch(configured,{...configured,month:'4',day:'27'}),{updates:{birthMonth:4,birthDay:27},requiresConfirmation:true})
})
test('first setup and public setting never invent unknown server permission or send unstated changes',()=>{
 const unknown=readBirthdayEditor({})
 assert.equal(unknown.canEdit,false)
 assert.throws(()=>birthdayPatch(unknown,{...unknown,month:'2',day:'29'}))
 const allowed=readBirthdayEditor({canEditBirthdate:true,birthMonth:null,birthDay:null})
 assert.deepEqual(birthdayPatch(allowed,allowed),{updates:{},requiresConfirmation:false})
 assert.deepEqual(birthdayPatch(allowed,{...allowed,month:'02',day:'29'}),{updates:{birthMonth:2,birthDay:29},requiresConfirmation:true})
 assert.deepEqual(birthdayPatch(allowed,{...allowed,public:true}),{updates:{},requiresConfirmation:false})
})
test('gender editor retains unchanged fields and validates custom copy without exposing it elsewhere',()=>{
 assert.equal(readGender('PRIVATE'),'PRIVATE')
 assert.equal(readGender('unexpected'),null)
 const base={gender:'PRIVATE' as const,customGender:''}
 assert.deepEqual(genderPatch(base,base),{})
 assert.deepEqual(genderPatch(base,{gender:'CUSTOM',customGender:' 自定义 '}),{gender:'CUSTOM',customGender:'自定义'})
 assert.throws(()=>genderPatch(base,{gender:'CUSTOM',customGender:'<script>'}))
 assert.deepEqual(genderPatch({gender:'CUSTOM',customGender:'自定义'},{gender:'PRIVATE',customGender:'自定义'}),{gender:'PRIVATE',customGender:null})
})

test('lunar birthday editor is server-capability aware and independent of Gregorian birthday',()=>{
 const old=readLunarBirthdayEditor({})
 assert.equal(old.supported,false)
 assert.deepEqual(lunarBirthdayPatch(old,{...old,enabled:true,month:'1',day:'1'}),{})
 const unset=readLunarBirthdayEditor({lunarBirthMonth:null,lunarBirthDay:null,lunarBirthIsLeap:null})
 assert.equal(unset.supported,true)
 assert.deepEqual(lunarBirthdayPatch(unset,unset),{})
 assert.throws(()=>lunarBirthdayPatch(unset,{...unset,enabled:true,month:'1',day:'31'}))
 assert.throws(()=>lunarBirthdayPatch(unset,{...unset,enabled:true,month:'1',day:''}))
 assert.deepEqual(lunarBirthdayPatch(unset,{...unset,enabled:true,month:'06',day:'30',isLeap:true}),{lunarBirthMonth:6,lunarBirthDay:30,lunarBirthIsLeap:true})
 const configured=readLunarBirthdayEditor({lunarBirthMonth:6,lunarBirthDay:30,lunarBirthIsLeap:true})
 assert.deepEqual(lunarBirthdayPatch(configured,{...configured,month:'06'}),{})
 assert.deepEqual(lunarBirthdayPatch(configured,{...configured,enabled:false}),{lunarBirthMonth:null,lunarBirthDay:null,lunarBirthIsLeap:null})
 assert.equal(readLunarBirthdayEditor({lunarBirthMonth:6,lunarBirthDay:null,lunarBirthIsLeap:true}).supported,false)
})
