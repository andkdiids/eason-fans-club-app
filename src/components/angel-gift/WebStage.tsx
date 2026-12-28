import { useCallback, useEffect, useRef, useState } from 'react'
import { View, AppState, useWindowDimensions } from 'react-native'
import { WebView } from 'react-native-webview'
import { useFocusEffect } from 'expo-router'
import { stageHTML } from '../../../renderer/angel/stage.generated'
import { apiClient } from '@/src/api/client'
import { motionAsset, type Disc, type Shelf } from '@/src/lib/angel-cd'
import type { AngelGiftDraw } from '@/src/types/angel-gift'

import { stageOrigin, trustedStageMessage } from '@/src/lib/angel-stage-origin'

const documentSource = { html: stageHTML, baseUrl: stageOrigin + '/' }
type Frame = Pick<View, 'measureInWindow'>
type Props = {
  shelf: Shelf
  title: string
  reduced: boolean
  paused: boolean
  waiting: boolean
  borrowed?: string
  empty?: string
  draws: AngelGiftDraw[] | null
  complete: () => void
  inspect: (frame: Frame, id: string) => void
  home: (disc: Disc, frame: Frame | null) => void
}
export function WebStage({
  shelf,
  title,
  reduced,
  paused,
  waiting,
  borrowed,
  empty,
  draws,
  complete,
  inspect,
  home,
}: Props) {
  const host = useRef<View>(null),
    web = useRef<WebView>(null)
  const { width } = useWindowDimensions()
  const [focused, focus] = useState(false)
  useFocusEffect(
    useCallback(() => {
      focus(true)
      return () => focus(false)
    }, []),
  )
  const [active, setActive] = useState(AppState.currentState === 'active')
  const [ready, setReady] = useState(0)
  const [failed, setFailed] = useState(false)
  const session = draws?.map((d) => d.id).join('/') || ''
  const payload = JSON.stringify({
    title,
    session,
    theme: shelf.theme,
    prizes: shelf.prizes.map((d) => ({
      id: d.id,
      title: d.title,
      type: d.type,
      badgeId: d.badgeId,
      image: d.image,
      motion: d.motion,
      owned: d.owned,
      isHiddenBadge: d.hidden,
      rarity: d.rarity,
      sleeve: {
        background: d.background,
        album: d.album,
        spine: d.spine,
        song: d.song,
        order: d.order,
        rarity: d.rarity,
      },
    })),
    draw: draws?.map((d) => ({
      id: d.id,
      title: d.prizeName,
      type: d.prizeType,
      rewardAmount: d.rewardAmount,
      image: d.badge?.imageUrl,
      badgeId: d.badge?.id,
      motion: d.badge?.motion,
      rarity: d.animationRarity ?? 'white',
      isHiddenBadge: d.isHiddenBadge,
    })),
    borrowedId: borrowed,
    empty,
    waiting,
    reduced,
    paused: !active || !focused || (!draws && paused),
  })
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'))
    return () => sub.remove()
  }, [])
  useEffect(() => {
    if (ready) web.current?.injectJavaScript(
      `document.documentElement.style.setProperty('--phone-vw','${width / 100}px');window.present(${payload});true;`,
    )
  }, [payload, ready, width])
  useEffect(() => {
    if (!ready || !draws) return
    let live = true
    for (const id of new Set(draws.map((d) => (d.badge?.motion ? d.badge.id : null)))) {
      if (!id || !/^[-a-zA-Z0-9_]{1,191}$/.test(id)) continue
      void apiClient
        .get<unknown>('/api/badges/' + id + '/motion', { authenticated: true, timeoutMs: 12000 })
        .then((r) => {
          const uri = motionAsset(r)
          if (live && uri)
            web.current?.injectJavaScript('window.motion(' + JSON.stringify(id) + ',' + JSON.stringify(uri) + ',' + JSON.stringify(session) + ');true;')
        })
        .catch(() => {
          /* Keep the server poster when the motion asset is unavailable. */
        })
    }
    return () => {
      live = false
    }
  }, [draws, ready, session])
  useEffect(() => {
    if (failed && draws) complete()
  }, [failed, draws, complete])
  return (
    <View
      ref={host}
      collapsable={false}
      style={{ height: Math.max(251, Math.min(278, width * 0.72)), overflow: 'hidden', borderRadius: 9 }}
    >
      <WebView
        ref={web}
        source={documentSource}
        style={{ backgroundColor: 'transparent' }}
        scrollEnabled={false}
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(r) => r.url === documentSource.baseUrl || r.url === 'about:blank'}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        javaScriptCanOpenWindowsAutomatically={false}
        setSupportMultipleWindows
        mixedContentMode="never"
        onOpenWindow={() => undefined}
        thirdPartyCookiesEnabled={false}
        domStorageEnabled={false}
        onLoadEnd={() => setReady((n) => n + 1)}
        onError={() => setFailed(true)}
        onRenderProcessGone={() => setFailed(true)}
        onMessage={({ nativeEvent: { data, url } }) => {
          if (!trustedStageMessage(url) || data.length > 1024) return
          let event
          try {
            event = JSON.parse(data)
          } catch {
            return
          }
          if (!event || typeof event !== 'object' || Array.isArray(event)) return
          if (event.type === 'complete' && session && event.session === session) {
            complete()
            return
          }
          if (event.type !== 'inspect' && event?.type !== 'home') return
          const disc = shelf.prizes.find((d) => d.id === event.id)
          if (!disc) return
          const rect = event.rect
          if (
            !rect ||
            ![rect.x, rect.y, rect.width, rect.height].every((n) => Number.isFinite(n) && Math.abs(n) < 4096) ||
            rect.width <= 0 ||
            rect.height <= 0
          ) {
            if (event.type === 'home' && disc.id === empty) home(disc, null)
            return
          }
          const frame: Frame = {
            measureInWindow: (cb) =>
              host.current?.measureInWindow((x, y) => cb(x + rect.x, y + rect.y, rect.width, rect.height)),
          }
          if (event.type === 'home' && disc.id === empty) home(disc, frame)
          if (event.type === 'inspect' && !paused && !waiting && !draws && disc.id !== empty) inspect(frame, disc.id)
        }}
      />
    </View>
  )
}
