import { Platform, Share } from 'react-native'
import { capturePostShareTask, completePostShareTask } from '@/src/lib/post-share-task'
import * as Sharing from 'expo-sharing'
import * as Clipboard from 'expo-clipboard'
import { requireNativeModule } from 'expo-modules-core'
import { buildGlobalShareLinkPayload, buildGlobalSharePayload, type GlobalShareTarget, type ShareSource } from '@/src/lib/global-share'

type ShareCardHandler = (target: GlobalShareTarget, imageUri?: string, source?: ShareSource) => Promise<void>
export type GlobalShareImageFactory = () => Promise<string>
export type GlobalShareMenuRequest = Readonly<{ target: GlobalShareTarget; source?: ShareSource; imageUri?: string; prepareImage?: GlobalShareImageFactory }>
type ShareMenuHandler = (request: GlobalShareMenuRequest) => void
type AndroidShareModule = {
  shareImage: (uri: string, title: string, message: string) => Promise<boolean>
  shareTextLink: (title: string, message: string) => Promise<boolean>
}
let cardHandler: ShareCardHandler | null = null
let menuHandler: ShareMenuHandler | null = null

export function registerGlobalShareCardHandler(handler: ShareCardHandler) {
  cardHandler = handler
  return () => { if (cardHandler === handler) cardHandler = null }
}

export function registerGlobalShareMenuHandler(handler: ShareMenuHandler) {
  menuHandler = handler
  return () => { if (menuHandler === handler) menuHandler = null }
}

/** Every share entry first opens the in-app choice panel. */
export async function openGlobalShareMenu(request: GlobalShareMenuRequest) {
  if (!menuHandler) throw new Error('分享面板暂不可用。')
  menuHandler(request)
}

/** Used when a render/capture fails and the user chooses the accessible text-link fallback. */
export async function shareGlobalText(target: GlobalShareTarget, source: ShareSource = 'app') {
  const task = capturePostShareTask(target)
  const payload = buildGlobalSharePayload(target, source)
  const result = await Share.share({ title: payload.title, message: payload.message }, { dialogTitle: payload.title })
  if (result.action === Share.sharedAction) await completePostShareTask(task)
}

/** Text-only link sharing: Android receives ACTION_SEND text/plain with no image stream. */
export async function shareGlobalLink(target: GlobalShareTarget) {
  const task = capturePostShareTask(target)
  const link = buildGlobalShareLinkPayload(target)
  if (!link) throw new Error('此内容暂时没有可公开访问的网页链接。')
  if (Platform.OS === 'android') {
    const module = requireNativeModule<AndroidShareModule>('EcfcGlobalShare')
    // The Web contract counts successful native share-panel dispatch, not opening our in-app menu.
    if (await module.shareTextLink(link.title, link.message)) await completePostShareTask(task)
    return
  }
  const result = await Share.share({ title: link.title, message: link.message }, { dialogTitle: link.title })
  if (result.action === Share.sharedAction) await completePostShareTask(task)
}

export async function copyGlobalShareLink(target: GlobalShareTarget) {
  const task = capturePostShareTask(target)
  const link = buildGlobalShareLinkPayload(target)
  if (!link) throw new Error('此内容暂时没有可公开访问的网页链接。')
  const copied = await Clipboard.setStringAsync(link.canonicalUrl)
  if (copied) await completePostShareTask(task)
}

/** Share a locally rendered card. Android uses ACTION_SEND with a FileProvider URI and text. */
export async function shareGlobalImage(uri: string, target: GlobalShareTarget, source: ShareSource = 'app') {
  const task = capturePostShareTask(target)
  const payload = buildGlobalSharePayload(target, source)
  if (Platform.OS === 'android') {
    const module = requireNativeModule<AndroidShareModule>('EcfcGlobalShare')
    if (await module.shareImage(uri, payload.title, payload.message)) await completePostShareTask(task)
    return
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('当前设备暂不支持分享文件。')
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: payload.title, UTI: 'public.png' })
  await completePostShareTask(task)
}

/** Share entry points are routed through one card generator mounted at the app root. */
export async function shareGlobalTarget(target: GlobalShareTarget, imageUri?: string, source: ShareSource = 'app', prepareImage?: GlobalShareImageFactory) {
  await openGlobalShareMenu({ target, imageUri, source, prepareImage })
}
