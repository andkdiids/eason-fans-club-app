import { Share } from 'react-native'
import * as Sharing from 'expo-sharing'
import { createGlobalShareDispatcher } from '@/src/lib/global-share'

/** Open the platform share sheet with sanitized public text or a rendered image. */
export const shareGlobalTarget = createGlobalShareDispatcher({
  shareText: ({ title, message }) => Share.share({ title, message }, { dialogTitle: title }),
  isFileSharingAvailable: () => Sharing.isAvailableAsync(),
  shareFile: (uri, options) => Sharing.shareAsync(uri, options),
})
