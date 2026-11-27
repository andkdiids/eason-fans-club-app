import assert from 'node:assert/strict'
import test from 'node:test'
import { buildProfileIdentityPatch } from '../src/lib/admin-profile-identity.ts'

const user = {
  birthMonth: 2, birthDay: 29, gender: 'CUSTOM', customGender: '自定义',
  location: { countryCode: 'CN', regionCode: 'CN-44' },
}

test('keeps untouched profile identity fields out of a write', () => {
  assert.deepEqual(buildProfileIdentityPatch(user, {}), {})
})

test('represents explicit clears and region changes', () => {
  assert.deepEqual(buildProfileIdentityPatch(user, { birthMonth: '', birthDay: '', gender: '', countryCode: '' }), {
    birthMonth: null, birthDay: null, gender: null, customGender: null, location: null,
  })
  assert.deepEqual(buildProfileIdentityPatch(user, { countryCode: 'JP', regionCode: '' }), {
    location: { countryCode: 'JP', regionCode: null },
  })
})

test('accepts leap day and rejects invalid dates and custom values', () => {
  assert.deepEqual(buildProfileIdentityPatch({}, { birthMonth: '2', birthDay: '29' }), { birthMonth: 2, birthDay: 29 })
  assert.throws(() => buildProfileIdentityPatch(user, { birthDay: '30' }), /生日/)
  assert.throws(() => buildProfileIdentityPatch(user, { customGender: '<无效>' }), /自定义性别/)
})
