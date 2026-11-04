import assert from 'node:assert/strict'
import test from 'node:test'
import { getLivePhotoUploadType, getMyLivePhotoCapacity } from './community'

test('My Live photo room matches Web category and total caps', () => {
  assert.equal(getMyLivePhotoCapacity('TICKET', 0, 0), 2)
  assert.equal(getMyLivePhotoCapacity('LIVE', 0, 0), 6)
  assert.equal(getMyLivePhotoCapacity('LIVE', 2, 5), 1)
  assert.equal(getMyLivePhotoCapacity('TICKET', 2, 0), 0)
  assert.equal(getMyLivePhotoCapacity('LIVE', 2, 6), 0)
})

test('My Live photo uploads preserve allowed MIME types and infer only supported extensions', () => {
  assert.deepEqual(getLivePhotoUploadType('image/jpeg', 'ticket.JPG', 'file:///ticket.JPG'), { mimeType: 'image/jpeg', extension: 'jpg' })
  assert.deepEqual(getLivePhotoUploadType(undefined, 'live.webp', undefined), { mimeType: 'image/webp', extension: 'webp' })
  assert.deepEqual(getLivePhotoUploadType(undefined, undefined, 'file:///live.avif?token=local'), { mimeType: 'image/avif', extension: 'avif' })
  assert.deepEqual(getLivePhotoUploadType(undefined, 'photo', 'file:///photo.png'), { mimeType: 'image/png', extension: 'png' })
  assert.equal(getLivePhotoUploadType('image/heic', 'photo.jpg', undefined), null)
  assert.equal(getLivePhotoUploadType(undefined, 'photo.gif', undefined), null)
  assert.equal(getLivePhotoUploadType(undefined, undefined, 'content://picker/unknown'), null)
})
