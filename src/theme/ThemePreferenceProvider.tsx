import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { useColorScheme, View } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { ThemeTransitionLayer, type ThemeAccentTransition } from '@/src/theme/ThemeTransitionLayer'
import { useReduceMotion } from '@/src/lib/use-reduce-motion'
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
import { themePointInRoot, themeRevealGeometry, toggledAppearance, type ThemePoint } from '@/src/theme/theme-transition'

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
  setPreference: (preference: AppearancePreference) => Promise<void>
  toggleResolvedAppearanceAt: (windowPoint?: ThemePoint) => Promise<void>
}

type MeasuredFrame = { x: number; y: number; width: number; height: number }

const AppearancePreferenceContext = createContext<AppearancePreferenceContextValue | null>(null)

export function ThemePreferenceProvider({ children }: PropsWithChildren) {
  const [preference, setPreferenceState] = useState<AppearancePreference>('system')
  const [transition, setTransition] = useState<ThemeAccentTransition | null>(null)
  const rootRef = useRef<View>(null)
  const rootFrameRef = useRef<MeasuredFrame | null>(null)
  const preferenceRef = useRef<AppearancePreference>('system')
  const userSelectedPreference = useRef(false)
  const transitionSequence = useRef(0)
  const activeTransitionRef = useRef<{ id: number; target: AppearancePreference } | null>(null)
  const persistenceQueue = useRef<Promise<void>>(Promise.resolve())
  const systemScheme = useColorScheme()
  const reduceMotion = useReduceMotion()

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
    ++transitionSequence.current
    activeTransitionRef.current = null
    setTransition(null)
    setPreferenceState(next)
    return persist(next)
  }, [persist])

  const toggleResolvedAppearanceAt = useCallback((windowPoint?: ThemePoint) => {
    const next = toggledAppearance(resolveDarkMode(preferenceRef.current, systemScheme))
    // Begin the visible circle with the old live theme still present. The new
    // live theme commits near the end of that same reveal, not on its first frame.
    userSelectedPreference.current = true
    preferenceRef.current = next

    const frame = rootFrameRef.current
    const localPoint = frame && windowPoint ? themePointInRoot(windowPoint, frame) : null
    const geometry = frame && localPoint ? themeRevealGeometry(frame.width, frame.height, localPoint) : null
    const id = ++transitionSequence.current
    const canReveal = Boolean(geometry && !reduceMotion)
    activeTransitionRef.current = canReveal ? { id, target: next } : null
    if (!canReveal) setPreferenceState(next)
    setTransition(geometry && !reduceMotion ? {
      ...geometry,
      id,
      color: next === 'dark' ? darkColors.background : lightColors.background,
      reducedMotion: false,
    } : null)

    // Serializing writes makes the last rapid toggle the persisted preference.
    return persist(next).catch(() => {
      if (__DEV__) console.warn('[ThemeTransition] preference could not be persisted')
    })
  }, [persist, reduceMotion, systemScheme])

  const onTransitionCommit = useCallback((id: number) => {
    const active = activeTransitionRef.current
    if (active?.id === id) setPreferenceState(active.target)
  }, [])

  const onTransitionFinish = useCallback((id: number) => {
    const active = activeTransitionRef.current
    if (active?.id === id) {
      setPreferenceState(active.target)
      activeTransitionRef.current = null
    }
    setTransition((current) => current?.id === id ? null : current)
  }, [])

  const measureRoot = useCallback(() => {
    rootRef.current?.measureInWindow((x, y, width, height) => {
      if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
        rootFrameRef.current = { x, y, width, height }
      }
    })
  }, [])

  const value = useMemo(() => ({ preference, setPreference, toggleResolvedAppearanceAt }), [preference, setPreference, toggleResolvedAppearanceAt])
  return (
    <AppearancePreferenceContext.Provider value={value}>
      <View ref={rootRef} collapsable={false} onLayout={measureRoot} style={providerStyles.root}>
        {children}
        {transition ? <ThemeTransitionLayer key={transition.id} transition={transition} onCommit={onTransitionCommit} onFinish={onTransitionFinish} /> : null}
      </View>
    </AppearancePreferenceContext.Provider>
  )
}

const providerStyles = { root: { flex: 1, position: 'relative' as const } } as const

export function useAppearancePreference() {
  const context = useContext(AppearancePreferenceContext)
  if (!context) throw new Error('useAppearancePreference must be used within ThemePreferenceProvider')
  return context
}

export function useAppTheme(): AppTheme {
  const systemScheme = useColorScheme()
  const preference = useContext(AppearancePreferenceContext)?.preference || 'system'
  const isDark = resolveDarkMode(preference, systemScheme)
  return {
    colors: isDark ? darkColors : lightColors,
    spacing,
    typography,
    radius,
    isDark,
  }
}
