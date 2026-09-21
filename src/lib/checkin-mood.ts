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

// This catalog mirrors the Web system emoji allowlist. It is a transport/UI
// contract, not a second mood enum; the server remains authoritative.
export const CHECKIN_CUSTOM_MOOD_EMOJIS = [
  '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '🥰', '😍', '😘', '😎', '🤔', '🥹', '😭', '😢', '😡', '😱', '😴', '🙄', '😮', '🥲', '😇', '🙂', '🙃', '😉', '😌', '😋', '🤭', '🫢', '🫣',
  '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '🩷', '🩵', '🩶', '💕', '💖', '💗', '💓', '💞', '💘', '💝', '💟', '❣️', '❤️‍🔥', '❤️‍🩹', '💔', '💌',
  '👍', '👎', '👏', '🙌', '🙏', '🤝', '👌', '✌️', '👀', '🔥', '🎉', '💯', '✨', '🤞', '🤟', '🤘', '👊', '✊', '🤛', '🤜', '👋', '🫶', '💪', '🫡', '🤙', '☝️', '👇', '👉', '👈', '👐',
  '🐱', '🐶', '🐰', '🐻', '🐼', '🐸', '🦊', '🐨', '🐯', '🐷', '🐹', '🐭', '🐮', '🦁', '🐵', '🐧', '🐦', '🐥', '🦄', '🐝', '🦋', '🐢', '🐬', '🐳', '🦦',
  '🎵', '🎶', '🎤', '🎧', '⭐', '✨', '🌟', '🌙', '💫', '🚑', '💙', '🏥', '🩺', '💊', '🩹', '🎼', '🎹', '🥁', '🎸', '🎺', '🎻', '📻', '💿', '📀', '🎙️', '🎚️', '🎛️',
  '🥳', '🤩', '😆', '😅', '🤣', '🥲', '😇', '😜', '😝', '🤗', '🤓', '🧐', '🤪', '😏', '😬', '🫠', '🫥', '🫤', '🥺', '😤', '🤯', '🥶', '🥵', '🤤', '🤫', '🫨', '💀', '👻', '👽', '🤖', '💩', '🌈', '☀️', '☁️', '🍀',
] as const

// Small convenience shortcuts only; validation still uses the Web allowlist.
export const CHECKIN_QUICK_MOOD_EMOJIS = ['😀', '😭', '🥹', '😴', '😡'] as const

export const CUSTOM_MOOD_MAX_GRAPHEMES = 7

type GraphemeSegmenter = {
  segment(value: string): Iterable<{ segment: string }>
}

function graphemes(value: string) {
  try {
    const Segmenter = (Intl as unknown as { Segmenter?: new (locales?: string | string[], options?: { granularity: 'grapheme' }) => GraphemeSegmenter }).Segmenter
    if (Segmenter) return Array.from(new Segmenter('zh-CN', { granularity: 'grapheme' }).segment(value), (part) => part.segment)
  } catch {
    // Fall back to code-point counting on older Android runtimes.
  }
  return Array.from(value)
}

export function countCustomMoodGraphemes(value: string) {
  return graphemes(value).length
}

export function truncateCustomMoodText(value: string, max = CUSTOM_MOOD_MAX_GRAPHEMES) {
  return graphemes(value).slice(0, max).join('')
}

export function normalizeCustomMoodText(value: string) {
  return value.normalize('NFKC').trim()
}

export type CustomMoodValidation =
  | { ok: true; emoji: string; text: string }
  | { ok: false; reason: 'emoji' | 'empty' | 'too-long' }

export function validateCustomMoodInput(emoji: string | null | undefined, value: string): CustomMoodValidation {
  if (!emoji || !(CHECKIN_CUSTOM_MOOD_EMOJIS as readonly string[]).includes(emoji)) return { ok: false, reason: 'emoji' }
  const text = normalizeCustomMoodText(value)
  if (!text || countCustomMoodGraphemes(text) === 0) return { ok: false, reason: 'empty' }
  if (countCustomMoodGraphemes(text) > CUSTOM_MOOD_MAX_GRAPHEMES) return { ok: false, reason: 'too-long' }
  return { ok: true, emoji, text }
}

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
