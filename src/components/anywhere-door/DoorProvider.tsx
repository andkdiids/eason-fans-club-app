import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react'
import { useAuth } from '@/src/auth/AuthProvider'
import { anywhereDoorApi } from '@/src/api/anywhere-door'
import { AnywhereDoorStore } from '@/src/lib/anywhere-door-store'

const Context = createContext<AnywhereDoorStore | null>(null)
function SessionStore({ userId, children }: PropsWithChildren<{ userId: string }>) {
  const [store] = useState(() => new AnywhereDoorStore(anywhereDoorApi, userId))
  useEffect(() => { store.activate(); return () => store.dispose() }, [store])
  return <Context.Provider value={store}>{children}</Context.Provider>
}
export function AnywhereDoorProvider({ children }: PropsWithChildren) {
  const auth = useAuth()
  return <SessionStore key={`${auth.sessionGeneration}:${auth.user?.id || ''}`} userId={auth.user?.id || ''}>{children}</SessionStore>
}
export function useAnywhereDoorStore() {
  const value = useContext(Context)
  if (!value) throw Error('随意门状态尚未初始化')
  return value
}
