export type CheckinMoodOption = {
  key: string
  icon: string
  label: string
}

// Keep the preset values aligned with the Web DAILY_MOODS contract.
export const CHECKIN_MOOD_OPTIONS = [
  { key: 'happy', icon: '😀', label: '开心' },
  { key: 'blessed', icon: '🥰', label: '很幸福' },
  { key: 'calm', icon: '😌', label: '平静' },
  { key: 'crying', icon: '😭', label: '想哭' },
  { key: 'tired', icon: '😴', label: '很累' },
  { key: 'annoyed', icon: '😤', label: '烦躁' },
  { key: 'sick', icon: '🤒', label: '生病中' },
  { key: 'missing', icon: '🥺', label: '想念Eason' },
  { key: 'looping', icon: '🎵', label: '今天循环陈奕迅' },
  { key: 'fulfilled', icon: '❤️', label: '今天很满足' },
] as const satisfies readonly CheckinMoodOption[]

export type CheckinMoodKey = (typeof CHECKIN_MOOD_OPTIONS)[number]['key']

export function getCheckinMoodOption(key: string | null | undefined) {
  return CHECKIN_MOOD_OPTIONS.find((option) => option.key === key) ?? null
}

export function formatCheckinMood(record: { mood?: string | null; moodType?: string | null; moodEmoji?: string | null; moodText?: string | null } | null | undefined) {
  if (!record) return null
  const emoji = record.moodEmoji?.trim() || ''
  const text = record.moodText?.trim() || ''
  if (record.moodType === 'CUSTOM' || emoji || text) {
    const custom = [emoji, text].filter(Boolean).join(' ')
    return custom || null
  }
  const preset = getCheckinMoodOption(record.mood)
  return preset ? `${preset.icon} ${preset.label}` : null
}
