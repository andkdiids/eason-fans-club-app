import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { AppState } from 'react-native'
import * as Device from 'expo-device'
import { Paths } from 'expo-file-system'
import { doorPreloadBudget } from '@/src/lib/door-playback-policy'
type Playback = { active: string | null; foreground: boolean; budget: number; caching: boolean; visibility: Record<string, number>; reportVisibility: (id: string, fraction: number | null) => void; activate: (id: string | null) => void; deactivate: (id: string) => void; register: (id: string, pause: () => void) => () => void; constrain: () => void; scrolled: () => void; subscribeScroll: (listener: () => void) => () => void }
const Context = createContext<Playback | null>(null)
export function DoorPlaybackProvider({ children }: PropsWithChildren) {
  const [active, setActive] = useState<string | null>(null), [foreground, setForeground] = useState(AppState.currentState === 'active'), [constrained, setConstrained] = useState(false)
  const players = useRef(new Map<string, () => void>())
  const [visibility, setVisibility] = useState<Record<string,number>>({})
  const reportVisibility = useCallback((id: string, fraction: number | null) => setVisibility(previous => {
    const next = fraction === null ? null : Math.round(Math.max(0, Math.min(1, fraction)) * 10) / 10
    if ((next === null && !(id in previous)) || previous[id] === next) return previous
    const values = { ...previous }; if (next === null) delete values[id]; else values[id] = next
    return values
  }), [])
  const register = useCallback((id: string, pause: () => void) => { players.current.set(id, pause); return () => { if (players.current.get(id) === pause) players.current.delete(id) } }, [])
  // Pause the previous native player before React can start the next one.
  // Effect ordering alone permits a brief overlap when scrolling upwards.
  const activate = useCallback((id: string | null) => { for (const [key,pause] of players.current) if (key !== id) pause(); setActive(id) }, [])
  const constrain = useCallback(() => setConstrained(true), [])
  const deactivate = useCallback((id: string) => setActive(previous => previous === id ? null : previous), [])
  const scrollListeners = useRef(new Set<() => void>())
  const scrolled = useCallback(() => { for (const listener of scrollListeners.current) listener() }, [])
  const subscribeScroll = useCallback((listener: () => void) => { scrollListeners.current.add(listener); return () => { scrollListeners.current.delete(listener) } }, [])
  useEffect(() => {
    const app = AppState.addEventListener('change', state => { setForeground(state === 'active'); if (state !== 'active') activate(null) })
    const memory = AppState.addEventListener('memoryWarning', () => { activate(null); constrain() })
    const focus = AppState.addEventListener('focus', scrolled)
    const blur = AppState.addEventListener('blur', () => activate(null))
    return () => { app.remove(); memory.remove(); focus.remove(); blur.remove() }
  }, [constrain, activate, scrolled])
  const value = useMemo(() => { const free = Paths.availableDiskSpace; return { active, foreground, activate, deactivate, register, visibility, reportVisibility, constrain, scrolled, subscribeScroll, budget: doorPreloadBudget(Device.totalMemory, free, constrained), caching: free > 512 * 1024 ** 2 } }, [active, foreground, activate, deactivate, register, visibility, reportVisibility, constrain, constrained, scrolled, subscribeScroll])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export function useDoorPlayback() { const value = useContext(Context); if (!value) throw Error('Door playback provider missing'); return value }
