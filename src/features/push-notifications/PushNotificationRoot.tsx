import { useEffect, useRef } from 'react'
import { useRouter } from 'expo-router'
import * as Notifications from 'expo-notifications'
import { shouldRedirectToLogin } from '@/src/auth/lifecycle'
import { useAuth } from '@/src/auth/AuthProvider'
import {
  ensureNotificationChannels,
  registerPushForCurrentUser,
  unregisterPushForCurrentUser,
} from '@/src/features/push-notifications/device-registration'
import {
  navigatePushPayload,
  replayPendingPushRoute,
  stashPushNavigationForLogin,
  type PushNavigationPayload,
} from '@/src/features/push-notifications/push-deep-link'

import { shouldSuppressForegroundBanner } from '@/src/features/direct-messages/active-conversation'

// Foreground Android notifications render through the system notification tray
// (heads-up) so behaviour matches background delivery exactly — except for a
// direct message the reader is already looking at, which is already on screen.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const suppressed = shouldSuppressForegroundBanner(notification.request.content.data)
    return {
      shouldShowBanner: !suppressed,
      shouldShowList: !suppressed,
      shouldPlaySound: !suppressed,
      shouldSetBadge: false,
    }
  },
})

function pushPayloadFromResponse(response: Notifications.NotificationResponse): PushNavigationPayload | null {
  const data = response.notification?.request?.content?.data
  if (!data || typeof data !== 'object') return null
  return data as PushNavigationPayload
}

/**
 * Root-level push notification plumbing: channels, token lifecycle bound to
 * the auth session, and tap-to-deep-link for foreground, background and
 * cold-start responses. Mounted once inside AuthProvider.
 */
export function PushNotificationRoot() {
  const router = useRouter()
  const { status } = useAuth()
  const lastResponse = Notifications.useLastNotificationResponse()
  const handledResponseKey = useRef<string | null>(null)

  useEffect(() => {
    void ensureNotificationChannels()
  }, [])

  // Token registration follows the signed-in user; failures are logged by the
  // registration helper and never surface as errors to the session.
  useEffect(() => {
    if (status !== 'authenticated') return
    void registerPushForCurrentUser()
  }, [status])

  // Logout removes the user association for this installation's token.
  useEffect(() => {
    if (!shouldRedirectToLogin(status)) return
    void unregisterPushForCurrentUser()
  }, [status])

  // Replay a stash that was created before login completed.
  useEffect(() => {
    if (status !== 'authenticated') return
    replayPendingPushRoute((route) => router.push(route as never))
  }, [router, status])

  useEffect(() => {
    if (!lastResponse) return
    const payload = pushPayloadFromResponse(lastResponse)
    if (!payload) return
    const responseKey = `${lastResponse.notification?.request?.identifier ?? ''}:${lastResponse.notification?.date ?? ''}`
    if (handledResponseKey.current === responseKey) return
    handledResponseKey.current = responseKey

    if (status === 'authenticated') {
      navigatePushPayload(payload, (route) => router.push(route as never))
    } else {
      stashPushNavigationForLogin(payload)
    }
  }, [lastResponse, router, status])

  return null
}
