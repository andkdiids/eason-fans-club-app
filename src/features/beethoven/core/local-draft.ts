import { File, Paths } from 'expo-file-system'
import type { BeadProjectData } from './types'

export type LocalBeethovenDraft = {
  id: string
  title: string
  data: BeadProjectData
  updatedAt: string
}

const draftFile = new File(Paths.document, 'beethoven-draft-v1.json')

export async function readLocalBeethovenDraft(): Promise<LocalBeethovenDraft | null> {
  if (!draftFile.exists) return null
  try {
    const parsed = JSON.parse(await draftFile.text()) as Partial<LocalBeethovenDraft>
    if (typeof parsed.id !== 'string' || typeof parsed.title !== 'string' || !parsed.data || typeof parsed.updatedAt !== 'string') return null
    return parsed as LocalBeethovenDraft
  } catch {
    return null
  }
}

export function writeLocalBeethovenDraft(draft: LocalBeethovenDraft) {
  draftFile.create({ intermediates: true, overwrite: true })
  draftFile.write(JSON.stringify(draft))
}

export function clearLocalBeethovenDraft() {
  if (draftFile.exists) draftFile.delete()
}
