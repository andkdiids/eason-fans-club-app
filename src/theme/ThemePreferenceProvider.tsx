import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { useColorScheme } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { darkColors, lightColors, type AppColors } from '@/src/theme/colors'
import { spacing } from '@/src/theme/spacing'
import { typography } from '@/src/theme/typography'
import { radius } from '@/src/theme/radius'
import {
  APPEARANCE_PREFERENCE_KEY,
  isAppearancePreference,
  resolveDarkMode,
  type AppearancePreference,
} from '@/src/theme/appearance-preference'
import { toggledAppearance } from '@/src/theme/theme-transition'

export { APPEARANCE_PREFERENCE_KEY, isAppearancePreference, resolveDarkMode } from '@/src/theme/appearance-preference'
export type { AppearancePreference } from '@/src/theme/appearance-preference'

export type AppTheme = {
  colors: AppColors
  spacing: typeof spacing
  typography: typeof typography
  radius: typeof radius
  isDark: boolean
}

type AppearancePreferenceContextValue = {
  preference: AppearancePreference
  resolvedAppearance: 'light' | 'dark'
  theme: AppTheme
  setPreference: (preference: AppearancePreference) => Promise<void>
  toggleResolvedAppearanceAt: () => void
}

const AppearancePreferenceContext = createContext<AppearancePreferenceContextValue | null>(null)

export function ThemePreferenceProvider({ children }: PropsWithChildren) {
  const [preference, setPreferenceState] = useState<AppearancePreference>('system')
  const preferenceRef = useRef<AppearancePreference>('system')
  const userSelectedPreference = useRef(false)
  const persistenceQueue = useRef<Promise<void>>(Promise.resolve())
  const systemScheme = useColorScheme()
  const resolvedAppearance: 'light' | 'dark' = resolveDarkMode(preference, systemScheme) ? 'dark' : 'light'
  const theme = useMemo<AppTheme>(() => ({
    colors: resolvedAppearance === 'dark' ? darkColors : lightColors,
    spacing,
    typography,
    radius,
    isDark: resolvedAppearance === 'dark',
  }), [resolvedAppearance])

  const persist = useCallback((next: AppearancePreference) => {
    const queued = persistenceQueue.current.catch(() => undefined)
      .then(() => SecureStore.setItemAsync(APPEARANCE_PREFERENCE_KEY, next))
    persistenceQueue.current = queued
    return queued
  }, [])

  useEffect(() => {
    let active = true
    void SecureStore.getItemAsync(APPEARANCE_PREFERENCE_KEY)
      .then((saved) => {
        if (active && !userSelectedPreference.current && isAppearancePreference(saved)) {
          preferenceRef.current = saved
          setPreferenceState(saved)
        }
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [])

  const setPreference = useCallback((next: AppearancePreference) => {
    userSelectedPreference.current = true
    preferenceRef.current = next
    setPreferenceState(next)
    return persist(next)
  }, [persist])

  const toggleResolvedAppearanceAt = useCallback(() => {
    const next = toggledAppearance(resolveDarkMode(preferenceRef.current, systemScheme))
    userSelectedPreference.current = true
    // The ref is authoritative between rapid taps, before React has rendered again.
    preferenceRef.current = next
    setPreferenceState(next)
    void persist(next).catch(() => {
      if (__DEV__) console.warn('[ThemePreference] preference could not be persisted')
    })
  }, [persist, systemScheme])

  const value = useMemo(() => ({ preference, resolvedAppearance, theme, setPreference, toggleResolvedAppearanceAt }), [preference, resolvedAppearance, theme, setPreference, toggleResolvedAppearanceAt])
  return <AppearancePreferenceContext.Provider value={value}>{children}</AppearancePreferenceContext.Provider>
}

export function useAppearancePreference() {
  const context = useContext(AppearancePreferenceContext)
  if (!context) throw new Error('useAppearancePreference must be used within ThemePreferenceProvider')
  return context
}

export function useAppTheme(): AppTheme {
  const context = useContext(AppearancePreferenceContext)
  if (!context) throw new Error('useAppTheme must be used within ThemePreferenceProvider')
  return context.theme
}
