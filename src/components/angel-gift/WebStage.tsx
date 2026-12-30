import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { View, AppState, BackHandler } from 'react-native'
import { useAppTheme } from '@/src/theme'
import { WebView } from 'react-native-webview'
import { useFocusEffect } from 'expo-router'
import { stageHTML } from '../../../renderer/angel/stage.generated'
import { apiClient } from '@/src/api/client'
import { motionAsset, type Disc, type Shelf } from '@/src/lib/angel-cd'
import type { AngelGiftDraw } from '@/src/types/angel-gift'

import { stageOrigin, trustedStageMessage } from '@/src/lib/angel-stage-origin'
import { planStagePresentation, type StagePresentationSent } from '@/src/lib/angel-stage-presentation'
import { parseRackPanEvent, type RackPanEvent } from '@/src/lib/angel-stage-layout'

const documentSource = { html: stageHTML, baseUrl: stageOrigin + '/' }
type Frame = Pick<View, 'measureInWindow'>
export type WebStageProps = {
  scopeKey: string
  duplicateTotal: number
  duplicateRequired: number | null
  failure: () => void
  shelf: Shelf
  title: string
  reduced: boolean
  paused: boolean
  waiting: boolean
  drawSpinStartedAt: number
  borrowed?: string
  empty?: string
  draws: AngelGiftDraw[] | null
  complete: () => void
  inspect: (frame: Frame, id: string) => void
  home: (disc: Disc, frame: Frame | null) => void
}
export type WebStageViewport = {left:number;top:number;width:number;height:number;viewWidth:number;viewHeight:number;phoneWidth:number}
export function WebStageRenderer({
  scopeKey,
  shelf,
  title,
  reduced,
  paused,
  waiting,
  drawSpinStartedAt,
  borrowed,
  empty,
  draws,
  complete,
  inspect,
  home,
  duplicateTotal,
  duplicateRequired,
  failure,
  viewport,
  full,
  rackVisible,
  scrolling,
  onRackPan,
  initialCursor=0,
  onCursor,
  onPaintReady,
}: WebStageProps & {viewport:WebStageViewport;full:boolean;rackVisible:boolean;scrolling:boolean;onRackPan:(event:RackPanEvent)=>void;initialCursor?:number;onCursor?:(scope:string,index:number)=>void;onPaintReady?:(scope:string,painted:boolean)=>void}) {
  const host = useRef<View>(null),
    web = useRef<WebView>(null)
  const appearance=useAppTheme()
  const [startingCursor]=useState(()=>Math.max(0,Math.min(shelf.prizes.length-1,initialCursor)))
  const [focused, focus] = useState(false)
  useFocusEffect(
    useCallback(() => {
      focus(true)
      return () => focus(false)
    }, []),
  )
  const [active, setActive] = useState(AppState.currentState === 'active')
  const [ready, setReady] = useState(0)
  const readyCounter=useRef(0),sentPresentation=useRef<StagePresentationSent|null>(null)
  const [failed, setFailed] = useState(false)
  const [readyViewport,setReadyViewport]=useState<string|null>(null)
  const viewportRevision=JSON.stringify([ready,full,viewport.left,viewport.top,viewport.width,viewport.height,viewport.viewWidth,viewport.viewHeight,viewport.phoneWidth])
  const failedReceipt=useRef('')
  const failureRef=useRef(failure)
  useLayoutEffect(()=>{failureRef.current=failure},[failure])
  // A new document is hidden until a React commit + two paint turns acknowledge it.
  // Later geometry updates keep the last painted document visible.
  const painted=readyViewport!==null&&!failed
  useEffect(()=>{onPaintReady?.(scopeKey,painted)},[onPaintReady,scopeKey,painted])
  const session = draws?.map((d) => d.id).join('/') || ''
  const {left,top,width:viewportWidth,height:viewportHeight,viewWidth,viewHeight,phoneWidth}=viewport
  // Content and geometry change rarely. Scrolling and pause are tiny independent
  // presentation updates, never reserialize/copy all media and receipt data.
  const contentPayload = useMemo(()=>JSON.stringify({
    title,
    session,
    drawSpinStartedAt,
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
    receipt: draws?.map(d=>({id:d.id,drawAt:d.drawAt,drawCost:d.drawCost,prizeName:d.prizeName,prizeType:d.prizeType,isNewBadge:d.isNewBadge,isDuplicate:d.isDuplicate,rewardAmount:d.rewardAmount,balanceAfter:d.balanceAfter,badge:d.badge?.serial?{serial:d.badge.serial}:null})),
    duplicateTotal,duplicateRequired,viewport:{left,top,width:viewportWidth,height:viewportHeight,viewWidth,viewHeight,phoneWidth},full,initialCursor:startingCursor,dark:appearance.isDark,
    borrowedId: borrowed,
    empty,
    reduced,
  }),[title,session,drawSpinStartedAt,shelf,draws,duplicateTotal,duplicateRequired,left,top,viewportWidth,viewportHeight,viewWidth,viewHeight,phoneWidth,full,startingCursor,appearance.isDark,borrowed,empty,reduced])
  const controlPayload=JSON.stringify({session,scrolling,waiting,paused:!active||!focused||!rackVisible||((!draws||waiting)&&paused)})
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'))
    return () => sub.remove()
  }, [])
  useEffect(() => {
    const command=planStagePresentation(sentPresentation.current,ready,contentPayload,controlPayload,viewportRevision)
    if(command.type==='none')return
    const target=web.current
    if(!target)return
    const {revision,seq}=command.state
    if(command.type==='full'){
      const ack=command.ackViewport?JSON.stringify(viewportRevision):'null'
      target.injectJavaScript(`document.documentElement.style.setProperty('--phone-vw','${phoneWidth / 100}px');window.present({...${contentPayload},...${controlPayload}},${revision},${ack});true;`)
    }else{
      target.injectJavaScript(`window.presentation(${controlPayload},${revision},${seq});true;`)
    }
    sentPresentation.current=command.state
  },[contentPayload,controlPayload,ready,phoneWidth,viewportRevision])
  useEffect(() => {
    if (!ready || !draws) return
    let live = true
    for (const id of new Set(draws.map((d) => (d.badge?.motion && !d.isHiddenBadge ? d.badge.id : null)))) {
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
    if (failed && session && failedReceipt.current!==session) {failedReceipt.current=session;failureRef.current()}
    if(failed && !session && !waiting){setFailed(false);web.current?.reload()}
  }, [failed, session, waiting])
  useEffect(()=>{
    // A slow or suspended WebView must never hide a committed reward indefinitely.
    // This only opens the existing native receipt; it never resubmits the draw.
    if(!full||!session||painted||!active||!focused)return
    const timer=setTimeout(()=>{
      if(failedReceipt.current!==session){failedReceipt.current=session;failureRef.current()}
    },4000)
    return()=>clearTimeout(timer)
  },[full,session,painted,active,focused])
  useEffect(()=>{
    if(!full)return
    const sub=BackHandler.addEventListener('hardwareBackPress',()=>{web.current?.injectJavaScript('window.dismissReceipt?.();true;');return true})
    return ()=>sub.remove()
  },[full])
  return (
    <View
      ref={host}
      collapsable={false}
      style={{ flex:1, overflow:'hidden' }}
    >
      <WebView
        ref={web}
        source={documentSource}
        style={{ backgroundColor: 'transparent',opacity:painted?1:0 }}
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
        onLoadStart={()=>{sentPresentation.current=null;setReadyViewport(null);setReady(0)}} onLoadEnd={()=>setReady(++readyCounter.current)}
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
          if(event.type==='viewport'){if(event.revision===viewportRevision)setReadyViewport(viewportRevision);return}
          if(event.type==='cursor'){
            if(!full&&Number.isSafeInteger(event.index)&&event.index>=0&&event.index<shelf.prizes.length)onCursor?.(scopeKey,event.index)
            return
          }
          if(event.type==='rack-pan'){
            const pan=parseRackPanEvent(event)
            if(pan&&(pan.phase==='end'||(!full&&!waiting&&!paused&&rackVisible&&active&&focused&&readyViewport===viewportRevision)))onRackPan(pan)
            return
          }
          if (event.type === 'complete' && session && event.session === session) {
            complete()
            return
          }
          if (full || (event.type !== 'inspect' && event?.type !== 'home')) return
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
