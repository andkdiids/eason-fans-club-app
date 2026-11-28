import type { ProfileIdentityPatch } from '../api/admin-workbench'

export function profileIdentityDraft(user: Record<string, unknown>) {
  const location = user.location as ProfileIdentityPatch['location']
  return {
    birthMonth: String(user.birthMonth ?? ''),
    birthDay: String(user.birthDay ?? ''),
    gender: String(user.gender ?? ''),
    customGender: String(user.customGender ?? ''),
    countryCode: location?.countryCode ?? '',
    regionCode: location?.regionCode ?? '',
  }
}

export function birthdayDays(month: string) {
  const value = Number(month)
  return value >= 1 && value <= 12 && Number.isInteger(value) ? new Date(Date.UTC(2000, value, 0)).getUTCDate() : 0
}

export function buildProfileIdentityPatch(user: Record<string, unknown>, draft: Record<string, string>): ProfileIdentityPatch {
  const current = profileIdentityDraft(user)
  const get = (key: keyof typeof current) => draft[key] ?? current[key]
  const patch: ProfileIdentityPatch = {}
  const month = get('birthMonth')
  const day = get('birthDay')
  if (month !== current.birthMonth || day !== current.birthDay) {
    if ((month || day) && (!/^\d+$/.test(day) || Number(day) < 1 || Number(day) > birthdayDays(month))) throw new Error('请选择有效的生日月日，或同时清除月和日')
    patch.birthMonth = month ? Number(month) : null
    patch.birthDay = day ? Number(day) : null
  }
  const gender = get('gender')
  const customGender = gender === 'CUSTOM' ? get('customGender').normalize('NFKC').trim() : ''
  if (gender !== current.gender || (gender === 'CUSTOM' && customGender !== current.customGender)) {
    if (gender === 'CUSTOM' && (!customGender || Array.from(customGender).length > 20 || /[<>\r\n]|javascript\s*:/iu.test(customGender))) throw new Error('请输入 1–20 个普通文本字符作为自定义性别')
    patch.gender = gender || null
    patch.customGender = customGender || null
  }
  const countryCode = get('countryCode')
  const regionCode = get('regionCode')
  if (countryCode !== current.countryCode || regionCode !== current.regionCode) {
    patch.location = countryCode ? { countryCode, regionCode: regionCode || null } : null
  }
  return patch
}
