import assert from 'node:assert/strict'
import test from 'node:test'
import { getPlazaSwipeTarget } from '../src/lib/plaza-primary-swipe'

test('plaza swipe follows Friends, Recommended, Latest order and respects edge stops', () => {
  assert.equal(getPlazaSwipeTarget('friends', -100, 0), 'recommend')
  assert.equal(getPlazaSwipeTarget('friends', 100, 0), null)
  assert.equal(getPlazaSwipeTarget('recommend', 100, 0), 'friends')
  assert.equal(getPlazaSwipeTarget('recommend', -100, 0), 'latest')
  assert.equal(getPlazaSwipeTarget('latest', 100, 0), 'recommend')
  assert.equal(getPlazaSwipeTarget('latest', -100, 0), null)
})

test('short horizontal motion needs a deliberate velocity and does not capture vertical scroll intent', () => {
  assert.equal(getPlazaSwipeTarget('recommend', -30, -180), null)
  assert.equal(getPlazaSwipeTarget('recommend', -30, -520), 'latest')
  assert.equal(getPlazaSwipeTarget('recommend', 80, 0), 'friends')
})
