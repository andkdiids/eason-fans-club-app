import { createContext, useCallback, useContext, useMemo, useRef, type PropsWithChildren } from 'react'

export type TabAction = 'reselect' | 'doublePress'
export type TabInteractionHandlers = Partial<Record<TabAction, () => void>>

type TabInteractionContextValue = {
  register: (routeName: string, handlers: TabInteractionHandlers) => () => void
  dispatch: (routeName: string, action: TabAction) => void
}

const TabInteractionContext = createContext<TabInteractionContextValue | null>(null)

export function TabInteractionProvider({ children }: PropsWithChildren) {
  const handlersByRoute = useRef(new Map<string, TabInteractionHandlers>())
  const register = useCallback((routeName: string, handlers: TabInteractionHandlers) => {
    handlersByRoute.current.set(routeName, handlers)
    return () => {
      if (handlersByRoute.current.get(routeName) === handlers) handlersByRoute.current.delete(routeName)
    }
  }, [])
  const dispatch = useCallback((routeName: string, action: TabAction) => {
    handlersByRoute.current.get(routeName)?.[action]?.()
  }, [])
  const value = useMemo(() => ({ register, dispatch }), [dispatch, register])

  return <TabInteractionContext.Provider value={value}>{children}</TabInteractionContext.Provider>
}

export function useTabInteraction() {
  const value = useContext(TabInteractionContext)
  if (!value) throw new Error('useTabInteraction must be used within TabInteractionProvider')
  return value
}
