import { apiClient } from '@/src/api/client'
import { SessionReadCache, beijingDay } from './session-read-cache'
export const displayReadCache = new SessionReadCache(() => apiClient.getSessionGeneration())
export const dailyDisplayKey = (resource: string) => `daily:${beijingDay()}:${resource}`
export const DAILY_DISPLAY_MAX_AGE = 5 * 60_000
