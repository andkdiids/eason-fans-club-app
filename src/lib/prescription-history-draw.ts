import type { PrescriptionDraw, PrescriptionHistoryRecord } from '@/src/types/phase5'

export function prescriptionHistoryRecordToDraw(record: PrescriptionHistoryRecord): PrescriptionDraw {
  return {
    id: record.id,
    userId: null,
    dateKey: record.dateKey,
    points: record.points,
    totalPoints: 0,
    prescriptionCode: record.prescriptionCode,
    issuedAt: record.issuedAtBeijing,
    issuedAtBeijing: record.issuedAtBeijing,
    lyric: record.lyric,
  }
}