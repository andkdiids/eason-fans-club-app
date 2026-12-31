export type BirthdayParts = { birthMonth: number; birthDay: number }
export type BirthdayEditorState = { month: string; day: string; canEdit: boolean; configured: boolean; public: boolean | null }
export function readBirthdayEditor(raw: Record<string, unknown>): BirthdayEditorState {
  return {
    month: Number.isInteger(raw.birthMonth) ? String(raw.birthMonth) : '',
    day: Number.isInteger(raw.birthDay) ? String(raw.birthDay) : '',
    canEdit: raw.canEditBirthdate === true,
    configured: raw.hasBirthdate === true || raw.birthMonth != null || raw.birthDay != null,
    public: typeof raw.birthdayPublic === 'boolean' ? raw.birthdayPublic : null,
  }
}
export function birthdayPatch(base: BirthdayEditorState, current: BirthdayEditorState): { updates: Partial<BirthdayParts> & { birthdayPublic?: boolean }; requiresConfirmation: boolean } {
  const updates: Partial<BirthdayParts> & { birthdayPublic?: boolean } = {}
  const month = current.month.trim()
  const day = current.day.trim()
  let requiresConfirmation = false
  if (month !== base.month || day !== base.day) {
    if (!base.canEdit) throw new Error('生日修改次数已用完或暂时无法获取权限。')
    if (!/^\d{1,2}$/.test(month) || !/^\d{1,2}$/.test(day)) throw new Error('请输入完整的公历出生月、日。')
    const m = Number(month), d = Number(day)
    // Match the server month/day rule, including the valid February 29 birthday.
    if (m < 1 || m > 12 || d < 1 || d > [31,29,31,30,31,30,31,31,30,31,30,31][m-1]) throw new Error('该公历日期不存在。')
    if (m !== Number(base.month) || d !== Number(base.day)) {
      updates.birthMonth = m
      updates.birthDay = d
      requiresConfirmation = true
    }
  }
  if (base.public !== null && typeof current.public === 'boolean' && current.public !== base.public) updates.birthdayPublic = current.public
  return { updates, requiresConfirmation }
}
export type EditableGender = 'MALE'|'FEMALE'|'CUSTOM'|'PRIVATE'|null
export const GENDER_LABELS: readonly { key: EditableGender; text: string }[] = [
  {key:'MALE',text:'男'},{key:'FEMALE',text:'女'},{key:'CUSTOM',text:'自定义'},{key:'PRIVATE',text:'保密'},
]
export function readGender(value: unknown): EditableGender {
  return GENDER_LABELS.some(option => option.key === value) ? value as EditableGender : null
}
export function genderPatch(base: {gender:EditableGender;customGender:string}, current:{gender:EditableGender;customGender:string}) {
  if (base.gender === current.gender && base.customGender === current.customGender) return {}
  const customGender = current.gender === 'CUSTOM' ? current.customGender.normalize('NFKC').trim() : null
  if (current.gender === 'CUSTOM' && (!customGender || [...customGender].length > 20 || /[<>\r\n]|javascript\s*:/iu.test(customGender))) throw new Error('自定义性别需为1至20个普通文字。')
  return { gender: current.gender, customGender }
}

export type LunarBirthdayParts = { lunarBirthMonth: number | null; lunarBirthDay: number | null; lunarBirthIsLeap: boolean | null }
export type LunarBirthdayEditorState = { supported: boolean; enabled: boolean; month: string; day: string; isLeap: boolean }

export function readLunarBirthdayEditor(raw: Record<string, unknown>): LunarBirthdayEditorState {
  const m = raw.lunarBirthMonth, d = raw.lunarBirthDay, leap = raw.lunarBirthIsLeap
  const configured = typeof m === 'number' && Number.isInteger(m) && m >= 1 && m <= 12 &&
    typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 30 && typeof leap === 'boolean'
  const supported = configured || (m === null && d === null && leap === null)
  return { supported, enabled: configured, month: configured ? String(m) : '', day: configured ? String(d) : '', isLeap: configured && leap === true }
}

export function lunarBirthdayPatch(base: LunarBirthdayEditorState, current: LunarBirthdayEditorState): Partial<LunarBirthdayParts> {
  if (!base.supported) return {}
  if (!current.enabled) return base.enabled ? { lunarBirthMonth: null, lunarBirthDay: null, lunarBirthIsLeap: null } : {}
  const month = current.month.trim(), day = current.day.trim()
  if (!/^\d{1,2}$/.test(month) || !/^\d{1,2}$/.test(day)) throw new Error('请输入完整的农历出生月、日。')
  const m = Number(month), d = Number(day)
  if (m < 1 || m > 12 || d < 1 || d > 30) throw new Error('农历生日需为1至12月、1至30日。')
  if (base.enabled && m === Number(base.month) && d === Number(base.day) && current.isLeap === base.isLeap) return {}
  return { lunarBirthMonth: m, lunarBirthDay: d, lunarBirthIsLeap: current.isLeap }
}
