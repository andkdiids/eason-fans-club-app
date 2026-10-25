export type PrescriptionSavePermission = Readonly<{
  status: string
  canAskAgain: boolean
}>

export type PrescriptionSaveFlowResult =
  | { status: 'saved' }
  | { status: 'permission-required'; canAskAgain: boolean }
  | { status: 'permission-error' }
  | { status: 'capture-error' }
  | { status: 'save-error' }

export async function savePrescriptionImage(input: Readonly<{
  permission: PrescriptionSavePermission | null
  requestPermission: () => Promise<PrescriptionSavePermission>
  capture: () => Promise<string>
  save: (fileUri: string) => Promise<unknown>
}>): Promise<PrescriptionSaveFlowResult> {
  let permission = input.permission
  if (permission?.status !== 'granted') {
    try {
      permission = await input.requestPermission()
    } catch {
      return { status: 'permission-error' }
    }
  }
  if (permission?.status !== 'granted') {
    return { status: 'permission-required', canAskAgain: permission?.canAskAgain ?? false }
  }

  let fileUri: string
  try {
    fileUri = await input.capture()
  } catch {
    return { status: 'capture-error' }
  }
  if (!fileUri.startsWith('file://')) return { status: 'capture-error' }

  try {
    await input.save(fileUri)
    return { status: 'saved' }
  } catch {
    return { status: 'save-error' }
  }
}
