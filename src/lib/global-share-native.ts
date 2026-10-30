import { Platform, Share } from 'react-native'
import * as Sharing from 'expo-sharing'
import { requireNativeModule } from 'expo-modules-core'
import { buildGlobalSharePayload, type GlobalShareTarget } from '@/src/lib/global-share'

type ShareCardHandler = (target: GlobalShareTarget, imageUri?: string) => Promise<void>
type AndroidShareModule = { shareImage: (uri: string, title: string, message: string) => Promise<boolean> }
let cardHandler: ShareCardHandler | null = null

export function registerGlobalShareCardHandler(handler: ShareCardHandler) {
  cardHandler = handler
  return () => { if (cardHandler === handler) cardHandler = null }
}

/** Used when a render/capture fails and the user chooses the accessible text-link fallback. */
export async function shareGlobalText(target: GlobalShareTarget) {
  const payload = buildGlobalSharePayload(target)
  await Share.share({ title: payload.title, message: payload.message }, { dialogTitle: payload.title })
}

/** Share a locally rendered card. Android uses ACTION_SEND with a FileProvider URI and text. */
export async function shareGlobalImage(uri: string, target: GlobalShareTarget) {
  const payload = buildGlobalSharePayload(target)
  if (Platform.OS === 'android') {
    const module = requireNativeModule<AndroidShareModule>('EcfcGlobalShare')
    await module.shareImage(uri, payload.title, payload.message)
    return
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('当前设备暂不支持分享文件。')
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: payload.title, UTI: 'public.png' })
}

/** Share entry points are routed through one card generator mounted at the app root. */
export async function shareGlobalTarget(target: GlobalShareTarget, imageUri?: string) {
  if (cardHandler) return cardHandler(target, imageUri)
  // Safe fallback for contexts mounted outside the app provider (for example isolated previews).
  await shareGlobalText(target)
}
