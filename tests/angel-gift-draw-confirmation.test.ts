import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ANGEL_GIFT_DRAW_CONFIRMATION_KEYS,
  getAngelGiftDrawConfirmation,
  isAngelGiftDrawConfirmationSkippedToday,
  localCalendarDateKey,
  saveAngelGiftDrawConfirmationSkipToday,
} from '../src/lib/angel-gift-draw-confirmation'

test('single draw only asks for confirmation when the visible collection is complete', () => {
  assert.equal(getAngelGiftDrawConfirmation(1, 74, 2, 3, 'theme-a'), null)
  assert.equal(getAngelGiftDrawConfirmation(1, 74, 0, 0, 'theme-a'), null)
  assert.deepEqual(getAngelGiftDrawConfirmation(1, 74, 3, 3, 'theme-a'), {
    kind: 'completedSingle',
    count: 1,
    campaignId: 'theme-a',
    title: '本期勋章已集齐',
    message: '你已拥有本期全部勋章，继续抽取仍可能获得重复勋章。',
  })
})

test('five and ten draws always use one dynamically priced confirmation, combining complete-set copy', () => {
  const five = getAngelGiftDrawConfirmation(5, 73, 0, 4, 'theme-b')
  assert.equal(five?.title, '确认 5 连抽？')
  assert.equal(five?.message, '本次将消耗 365 挂号费进行 5 连抽。')
  const fiveComplete = getAngelGiftDrawConfirmation(5, 73, 4, 4, 'theme-b')
  assert.equal(fiveComplete?.message, '你已拥有本期全部勋章。本次将消耗 365 挂号费进行 5 连抽，仍可能获得重复勋章。')
  const ten = getAngelGiftDrawConfirmation(10, 81, 0, 4, 'theme-c')
  assert.equal(ten?.title, '确认 10 连抽？')
  assert.equal(ten?.message, '本次将消耗 810 挂号费进行 10 连抽。')
  const tenComplete = getAngelGiftDrawConfirmation(10, 81, 4, 4, 'theme-c')
  assert.equal(tenComplete?.message, '你已拥有本期全部勋章。本次将消耗 810 挂号费进行 10 连抽，仍可能获得重复勋章。')
})

test('daily suppression keys are independent and expire on local calendar date changes', async () => {
  const stored = new Map<string, string>()
  const store = {
    getItemAsync: async (key: string) => stored.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => { stored.set(key, value) },
  }
  assert.equal(new Set(Object.values(ANGEL_GIFT_DRAW_CONFIRMATION_KEYS)).size, 3)
  assert.equal(localCalendarDateKey(new Date(2026, 9, 30, 23, 59)), '2026-10-30')
  await saveAngelGiftDrawConfirmationSkipToday('five', store, new Date(2026, 9, 30, 23, 59))
  assert.equal(await isAngelGiftDrawConfirmationSkippedToday('five', store, new Date(2026, 9, 30, 23, 59)), true)
  assert.equal(await isAngelGiftDrawConfirmationSkippedToday('ten', store, new Date(2026, 9, 30, 23, 59)), false)
  assert.equal(await isAngelGiftDrawConfirmationSkippedToday('five', store, new Date(2026, 9, 31, 0, 1)), false)
})
