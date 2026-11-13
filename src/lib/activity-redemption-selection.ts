import type { ActivityRedemptionEntitlement, ActivityRedemptionLookup, ActivityRedemptionSelection } from '../api/activity-admin'

export function canSelectRedemption(item: ActivityRedemptionEntitlement, lookup: ActivityRedemptionLookup, choices: readonly ActivityRedemptionSelection[]) {
  if (!item.selectable || item.status !== 'PENDING') return false
  const checkedIn = Boolean(lookup.registration.checkedInAt || lookup.registration.verifiedAt)
  const selectedCheckin = choices.some((choice) => choice.type === 'ACTIVITY_REGISTRATION' && choice.id === lookup.registration.id)
  return item.redeemable || (item.redemptionState === 'WAITING_FOR_CHECK_IN' && (checkedIn || selectedCheckin))
}

export function normalizeRedemptionSelection(lookup: ActivityRedemptionLookup, choices: readonly ActivityRedemptionSelection[]) {
  return lookup.entitlements.filter((item) => choices.some((choice) => choice.type === item.type && choice.id === item.id)
    && canSelectRedemption(item, lookup, choices)).map(({ type, id }) => ({ type, id }))
}

export function defaultRedemptionSelection(lookup: ActivityRedemptionLookup) {
  const choices = lookup.entitlements.filter((item) => item.defaultSelected).map(({ type, id }) => ({ type, id }))
  return normalizeRedemptionSelection(lookup, choices)
}

/** Freeze exactly the displayed server-issued items before opening confirmation. */
export function redemptionConfirmationSnapshot(lookup: ActivityRedemptionLookup, choices: readonly ActivityRedemptionSelection[]) {
  const selection = normalizeRedemptionSelection(lookup, choices)
  const items = lookup.entitlements.filter((item) => selection.some((choice) => choice.type === item.type && choice.id === item.id))
    .map((item) => ({ ...item, requires: [...item.requires] }))
  return { activityId: lookup.activity.id, token: lookup.token, selection, items, user: { ...lookup.user }, activity: { ...lookup.activity } }
}

export type RedemptionConfirmation = ReturnType<typeof redemptionConfirmationSnapshot>
