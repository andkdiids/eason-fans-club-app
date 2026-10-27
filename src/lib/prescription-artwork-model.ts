import type { PrescriptionDraw } from '@/src/types/phase5'
import { prescriptionArtworkUid, type PrescriptionArtworkIdentity } from '@/src/lib/prescription-artwork-identity'

export type PrescriptionArtworkForeground = Readonly<{
  brand: string
  date: string
  title: string
  quote: string
  reward: string
  uid: string
  nickname: string
}>

export function prescriptionArtworkForeground(draw: PrescriptionDraw, identity: PrescriptionArtworkIdentity = {}): PrescriptionArtworkForeground {
  return {
    brand: '私家E院 ECFC',
    date: draw.dateKey.replaceAll('-', '.'),
    title: draw.lyric?.songTitle?.trim() || '',
    quote: draw.lyric?.text?.trim() ? '「' + draw.lyric.text.trim() + '」' : '',
    reward: '挂号费 +' + draw.points,
    uid: prescriptionArtworkUid(identity.uid),
    nickname: typeof identity.nickname === 'string' ? identity.nickname.trim() : '',
  }
}
