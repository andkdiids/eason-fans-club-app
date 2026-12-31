export const PRIVACY_KEYS = ['showCheckInHistory','showCheckInMessages','showPosts','showComments','showConcertHistory','showActivityHistory','showBadgeHistory','showRatings','showSalon','hideSocialConnections'] as const
export const POST_WINDOWS = ['ALL','SIX_MONTHS','THREE_MONTHS','ONE_MONTH','THREE_DAYS','ONLY_ME'] as const
export const CHECKIN_WINDOWS = ['ALL','THREE_DAYS','ONLY_ME'] as const
export type ProfilePrivacyKey=typeof PRIVACY_KEYS[number]
export type ProfilePostWindow=typeof POST_WINDOWS[number]
export type ProfileCheckinWindow=typeof CHECKIN_WINDOWS[number]
export type NativeProfilePrivacySettings=Record<ProfilePrivacyKey,boolean>&{profilePostWindow:ProfilePostWindow;profileCheckInMessageWindow:ProfileCheckinWindow}
export function normalizeNativePrivacy(value:unknown):NativeProfilePrivacySettings {
  if(!value||typeof value!=='object')throw Error('Invalid privacy response')
  const raw=value as Record<string,unknown>
  const result:Partial<NativeProfilePrivacySettings>={}
  for(const key of PRIVACY_KEYS){
    if(typeof raw[key]!=='boolean')throw Error('Invalid privacy response')
    result[key]=raw[key]
  }
  if(!POST_WINDOWS.includes(raw.profilePostWindow as ProfilePostWindow)||!CHECKIN_WINDOWS.includes(raw.profileCheckInMessageWindow as ProfileCheckinWindow))throw Error('Invalid privacy window')
  result.profilePostWindow=raw.profilePostWindow as ProfilePostWindow
  result.profileCheckInMessageWindow=raw.profileCheckInMessageWindow as ProfileCheckinWindow
  return result as NativeProfilePrivacySettings
}
