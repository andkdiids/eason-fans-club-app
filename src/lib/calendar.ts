import type { CheckinHistoryRecord } from '@/src/types/phase5'

export type CalendarCell = {
  dateKey: string
  day: number
  inMonth: boolean
  record: CheckinHistoryRecord | null
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

export function buildCalendarWeeks(year: number, month: number, records: CheckinHistoryRecord[]) {
  const firstDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const recordMap = new Map(records.map((record) => [record.dateKey, record]))
  const cellCount = Math.ceil((firstDay + daysInMonth) / 7) * 7
  const cells: CalendarCell[] = []

  for (let index = 0; index < cellCount; index += 1) {
    const date = new Date(Date.UTC(year, month - 1, 1 - firstDay + index))
    const cellYear = date.getUTCFullYear()
    const cellMonth = date.getUTCMonth() + 1
    const day = date.getUTCDate()
    const dateKey = `${cellYear}-${pad(cellMonth)}-${pad(day)}`
    cells.push({ dateKey, day, inMonth: cellMonth === month && cellYear === year, record: recordMap.get(dateKey) || null })
  }

  const weeks: CalendarCell[][] = []
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7))
  return weeks
}
