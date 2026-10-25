import { createContext, useContext, useMemo, useState, type Dispatch, type PropsWithChildren, type SetStateAction } from 'react'
import type { BeadProjectData } from './core/types'

export type BeethovenSession = {
  id: string
  title: string
  data: BeadProjectData
  dirty: boolean
  updatedAt: string
}

type SessionContextValue = {
  session: BeethovenSession | null
  setSession: Dispatch<SetStateAction<BeethovenSession | null>>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function BeethovenProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<BeethovenSession | null>(null)
  const value = useMemo(() => ({ session, setSession }), [session])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useBeethovenSession() {
  const value = useContext(SessionContext)
  if (!value) throw new Error('BeethovenProvider is missing')
  return value
}
