// Android WebMessageListener reports an origin. Legacy bridges report the document URL.
export const stageOrigin = 'https://angel-render.invalid'
export function trustedStageMessage(url: string): boolean {
  return url === stageOrigin || url === stageOrigin + '/'
}
