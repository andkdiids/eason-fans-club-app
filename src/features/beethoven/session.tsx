import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type PropsWithChildren, type SetStateAction } from 'react'
import { apiClient } from '@/src/api/client'
import { randomUUID } from 'expo-crypto'
import type { BeadProjectData } from './core/types'
export type BeethovenSession = {id:string;title:string;description?:string|null;physicalCoverImage?:string|null;data:BeadProjectData;dirty:boolean;updatedAt:string}
type SessionContextValue = {ownerId:string|null;cacheScope:string;isCurrent:()=>boolean;session:BeethovenSession|null;setSession:Dispatch<SetStateAction<BeethovenSession|null>>}
const SessionContext=createContext<SessionContextValue|null>(null)
export function BeethovenProvider({children,ownerId}:PropsWithChildren<{ownerId:string|null}>){
 const [generation]=useState(()=>apiClient.getSessionGeneration()),[cacheScope]=useState(()=>randomUUID()),active=useRef(true)
 const [session,setSession]=useState<BeethovenSession|null>(null)
 useEffect(()=>{active.current=true;return()=>{active.current=false}},[])
 const isCurrent=useCallback(()=>Boolean(ownerId)&&active.current&&generation===apiClient.getSessionGeneration(),[generation,ownerId])
 const value=useMemo(()=>({session,setSession,ownerId,cacheScope,isCurrent}),[session,ownerId,cacheScope,isCurrent])
 return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
export function useBeethovenSession(){const value=useContext(SessionContext);if(!value)throw Error('BeethovenProvider is missing');return value}
