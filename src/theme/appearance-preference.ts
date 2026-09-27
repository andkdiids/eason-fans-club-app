export type AppearancePreference = 'system' | 'light' | 'dark'

export const APPEARANCE_PREFERENCE_KEY = 'ecfc_appearance_preference'

export function isAppearancePreference(value: unknown): value is AppearancePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

export function resolveDarkMode(preference: AppearancePreference, systemScheme: 'light' | 'dark' | 'unspecified' | null) {
  return preference === 'dark' || (preference === 'system' && systemScheme === 'dark')
}
