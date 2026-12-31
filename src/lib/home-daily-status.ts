import type { CheckinStatus, PrescriptionStatus } from '@/src/types/phase5'
const fmt = new Intl.NumberFormat('zh-CN')
export function homeDailyStatusLabels(checkin: Pick<CheckinStatus, 'checkedToday' | 'todayCount'> | null, prescription: Pick<PrescriptionStatus, 'hasDrawn' | 'draw'> | null) {
  const count = checkin?.todayCount
  const reward = prescription?.draw?.points
  return {
    checkin: !checkin ? '—' : !checkin.checkedToday ? '未挂号' : typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? fmt.format(count) : '—',
    prescription: !prescription ? '—' : !prescription.hasDrawn ? '待领取' : typeof reward === 'number' && Number.isSafeInteger(reward) && reward >= 0 ? '+' + fmt.format(reward) : '已领取',
  }
}
