import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Dimensions, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import Svg, { Path } from 'react-native-svg'
import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs'
import { Avatar } from '@/src/components/Avatar'
import { ActiveTabDocumentHeart } from '@/src/components/ActiveTabDocumentHeart'
import { useAuth } from '@/src/auth/AuthProvider'
import { useEcenterCenter } from '@/src/components/EcenterSheet'
import { useTabInteraction } from '@/src/components/TabInteractionContext'
import { useReduceMotion } from '@/src/lib/use-reduce-motion'
import { logQaDiagnostic } from '@/src/lib/qa-diagnostics'
import { type HorizontalFrame } from '@/src/lib/tab-bar-geometry'
import { useAppTheme } from '@/src/theme'
import { EasMusicMiniPlayer } from '@/src/features/easmusic/EasMusicPlayer'

type VisibleRoute = 'easmusic' | 'index' | 'home' | 'active-syndrome' | 'profile'
type TabDefinition = { route: VisibleRoute; label: string; iosOutline?: string; iosFilled?: string; androidOutline?: AndroidSymbol; androidFilled?: AndroidSymbol }
type LayoutPart = 'cell' | 'content' | 'icon' | 'iconVisual' | 'label' | 'avatar' | 'avatarVisual'
type TabGeometry = Partial<Record<LayoutPart, HorizontalFrame>>
type MeasurableTarget = { measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void } | null

const tabs: TabDefinition[] = [
  { route: 'easmusic', label: 'EasMusic', iosOutline: 'music.note', iosFilled: 'music.note.list', androidOutline: 'music_note', androidFilled: 'library_music' },
  { route: 'index', label: 'E院广场', iosOutline: 'bubble.left.and.bubble.right', iosFilled: 'bubble.left.and.bubble.right.fill', androidOutline: 'chat_bubble_outline', androidFilled: 'forum' },
  { route: 'home', label: '首页', iosOutline: 'house', iosFilled: 'house.fill', androidOutline: 'home', androidFilled: 'home_filled' },
  { route: 'active-syndrome', label: '活跃症' },
  { route: 'profile', label: '我的', iosOutline: 'person.crop.circle', iosFilled: 'person.crop.circle.fill', androidOutline: 'account_circle', androidFilled: 'account_circle' },
]

function TabGlyph({ route, focused, color }: { route: Exclude<VisibleRoute, 'profile' | 'active-syndrome'>; focused: boolean; color: string }) {
  const strokeWidth = focused ? 2 : 1.8
  const shared = { fill: 'none', stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return <Svg width={23} height={23} viewBox="0 0 24 24" accessible={false}>
    {route === 'easmusic' ? <>
      <Path d="M10 16V6l10-2v10" {...shared} />
      <Path d="M10 16.5c0 1.7-1.4 3-3.1 3S4 18.6 4 17s1.4-3 3.1-3c1.5 0 2.9.9 2.9 2.5Zm10-2.5c0 1.7-1.4 3-3.1 3S14 16.1 14 14.5s1.4-3 3.1-3c1.5 0 2.9.9 2.9 2.5Z" fill={color} stroke={color} strokeWidth={1} />
    </> : null}
    {route === 'index' ? <Path d="M4 5.5h16v11H10l-5 3.5v-3.5H4z" {...shared} fill={focused ? color : 'none'} /> : null}
    {route === 'home' ? <>
      <Path d="m3 10.8 9-7.5 9 7.5v9.7h-6v-6h-6v6H3z" {...shared} fill={focused ? color : 'none'} />
      {focused ? <Path d="M10 14.5h4v6h-4z" fill={color} stroke="none" /> : null}
    </> : null}
  </Svg>
}

type TabButtonProps = {
  tab: TabDefinition
  focused: boolean
  onSingle: () => void
  onDouble: () => void
  onSwipeSnap?: (snap: 'closed' | 'half' | 'full') => void
  canSwipeHome?: boolean
  userUid?: number
  userLabel?: string
  avatarUrl?: string | null
  reduceMotion: boolean
  isCenterOpen: boolean
  indicatorY: SharedValue<number>
  indicatorWidth: SharedValue<number>
  onTabLayout: (route: VisibleRoute, part: LayoutPart, event: LayoutChangeEvent, target: MeasurableTarget) => void
}

function TabButton({ tab, focused, onSingle, onDouble, onSwipeSnap, canSwipeHome = false, userUid, userLabel, avatarUrl, reduceMotion, isCenterOpen, indicatorY, indicatorWidth, onTabLayout }: TabButtonProps) {
  const theme = useAppTheme()
  const cellRef = useRef<View>(null)
  const contentRef = useRef<View>(null)
  const iconSlotRef = useRef<View>(null)
  const iconVisualRef = useRef<View>(null)
  const labelRef = useRef<Text>(null)
  const avatarFrameRef = useRef<View>(null)
  const avatarVisualRef = useRef<View>(null)
  const { translationY, isDragging, availableHeight, halfOffset, setSnapFromGesture, hideFromGesture } = useEcenterCenter()
  const startY = useSharedValue(0)
  const isOpening = useSharedValue(false)
  const pressScale = useSharedValue(1)
  const scheduleSingle = useCallback(() => onSingle(), [onSingle])
  const scheduleDouble = useCallback(() => onDouble(), [onDouble])
  const activeDoubleAction = focused && (tab.route === 'home' || tab.route === 'index' || tab.route === 'active-syndrome')

  const doubleTap = useMemo(() => Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(220)
    .maxDelay(200)
    .onEnd((_event, success) => {
      if (success) scheduleOnRN(scheduleDouble)
    }), [scheduleDouble])
  const singleTap = useMemo(() => Gesture.Tap()
    .maxDuration(220)
    .onEnd((_event, success) => {
      if (success) scheduleOnRN(scheduleSingle)
    }), [scheduleSingle])
  const activeTapGesture = useMemo(() => Gesture.Exclusive(doubleTap, singleTap), [doubleTap, singleTap])
  const handlePressIn = useCallback(() => {
    // eslint-disable-next-line react-hooks/immutability -- Reanimated SharedValue provides immediate native press feedback.
    pressScale.value = withTiming(0.97, { duration: 45 })
  }, [pressScale])
  const handlePressOut = useCallback(() => {
    // eslint-disable-next-line react-hooks/immutability -- Reanimated SharedValue restores the native press feedback on release.
    pressScale.value = withTiming(1, { duration: 90 })
  }, [pressScale])

  const swipeGesture = useMemo(() => Gesture.Pan()
    .enabled(canSwipeHome && !isCenterOpen)
    .activeOffsetY([-12, 12])
    .failOffsetX([-28, 28])
    .onStart(() => {
      cancelAnimation(indicatorY)
      // eslint-disable-next-line react-hooks/immutability -- Shared gesture ownership prevents layout work from taking the pan.
      isDragging.value = true
      if (focused && tab.route === 'home') {
        // eslint-disable-next-line react-hooks/immutability -- Home handle follows drag progress on the UI thread.
        indicatorY.value = 0
        // eslint-disable-next-line react-hooks/immutability -- Home handle follows drag progress on the UI thread.
        indicatorWidth.value = 21
      }
      // eslint-disable-next-line react-hooks/immutability -- UI-thread gesture state is stored in Reanimated shared values.
      startY.value = translationY.value
      // eslint-disable-next-line react-hooks/immutability -- UI-thread gesture state is stored in Reanimated shared values.
      isOpening.value = false
    })
    .onUpdate((event) => {
      if (event.translationY >= -10) return
      // eslint-disable-next-line react-hooks/immutability -- UI-thread gesture state is stored in Reanimated shared values.
      if (!isOpening.value) isOpening.value = true
      // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value drives the gesture on the UI thread.
      translationY.value = Math.max(0, Math.min(availableHeight, startY.value + event.translationY))
      if (focused && tab.route === 'home') {
        const progress = Math.min(1, Math.max(0, -event.translationY / Math.max(halfOffset, 1)))
        // eslint-disable-next-line react-hooks/immutability -- Home handle follows drag progress on the UI thread.
        indicatorY.value = -2.5 * progress
        // eslint-disable-next-line react-hooks/immutability -- Home handle follows drag progress on the UI thread.
        indicatorWidth.value = 21 + 4 * progress
      }
    })
    .onEnd((event, success) => {
      if (!success || !isOpening.value) {
        // eslint-disable-next-line react-hooks/immutability -- Release shared gesture ownership after a tap/cancel.
        isDragging.value = false
        if (focused && tab.route === 'home') {
          // eslint-disable-next-line react-hooks/immutability -- Restore the idle handle after a cancelled swipe.
          indicatorWidth.value = withTiming(21, { duration: 100 })
          // eslint-disable-next-line react-hooks/immutability -- Restore the idle handle after a cancelled swipe.
          indicatorY.value = reduceMotion ? 0 : withRepeat(withSequence(
            withTiming(-2, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
            withTiming(0, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
          ), -1, false)
        }
        return
      }
      const projected = Math.max(0, Math.min(availableHeight, translationY.value + event.velocityY * 0.16))
      const target: 'closed' | 'half' | 'full' = projected < halfOffset * 0.52
        ? 'full'
        : projected < availableHeight - 54 || event.velocityY < -460
          ? 'half'
          : 'closed'
      if (focused && tab.route === 'home') {
        indicatorWidth.value = withTiming(21, { duration: 100 })
        indicatorY.value = withTiming(0, { duration: reduceMotion ? 0 : 120 })
      }
      const targetY = target === 'full' ? 0 : target === 'half' ? halfOffset : availableHeight
      const onSnapComplete = (finished: boolean | undefined) => {
        'worklet'
        if (!finished) return
        isDragging.value = false
        if (target === 'closed' && focused && tab.route === 'home' && !reduceMotion) {
          indicatorY.value = withRepeat(withSequence(
            withTiming(-2, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
            withTiming(0, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
          ), -1, false)
        }
        if (onSwipeSnap) scheduleOnRN(onSwipeSnap, target)
        else scheduleOnRN(setSnapFromGesture, target)
        if (target === 'closed') scheduleOnRN(hideFromGesture)
      }
      if (reduceMotion) {
        // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value drives the release animation on the UI thread.
        translationY.value = withTiming(targetY, { duration: 100 }, onSnapComplete)
      } else {
        translationY.value = withSpring(targetY, { damping: 30, stiffness: 260, overshootClamping: true }, onSnapComplete)
      }
    })
    .onFinalize((_event, success) => {
      if (success) return
      // eslint-disable-next-line react-hooks/immutability -- Reset shared ownership after a cancelled pan.
      isDragging.value = false
    }), [availableHeight, canSwipeHome, focused, halfOffset, hideFromGesture, indicatorWidth, indicatorY, isCenterOpen, isDragging, isOpening, onSwipeSnap, reduceMotion, setSnapFromGesture, startY, tab.route, translationY])
  const tabGesture = useMemo(
    () => activeDoubleAction ? Gesture.Simultaneous(activeTapGesture, swipeGesture) : swipeGesture,
    [activeDoubleAction, activeTapGesture, swipeGesture],
  )

  const handleAccessibilityAction = useCallback((event: { nativeEvent: { actionName: string } }) => {
    if (event.nativeEvent.actionName === 'activate') onSingle()
  }, [onSingle])
  const color = focused ? theme.colors.text : theme.colors.textMuted
  const androidName = (focused ? tab.androidFilled : tab.androidOutline) as AndroidSymbol
  const iosName = (focused ? tab.iosFilled : tab.iosOutline) as string
  const pressedStyle = useAnimatedStyle(() => ({ transform: [{ scale: pressScale.value }] }))
  return <GestureDetector gesture={tabGesture}>
    <Pressable
      ref={cellRef}
      accessible
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: focused }}
      accessibilityActions={[{ name: 'activate', label: tab.label }]}
      onAccessibilityAction={handleAccessibilityAction}
      onPress={activeDoubleAction ? undefined : onSingle}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onLayout={(event) => onTabLayout(tab.route, 'cell', event, cellRef.current)}
      testID={`bottom-tab-${tab.route}`}
      style={styles.tabButton}
    >
      <Animated.View style={[styles.tabContent, pressedStyle]}>
        <View ref={contentRef} style={styles.centerContainer} onLayout={(event) => onTabLayout(tab.route, 'content', event, contentRef.current)}>
          <View ref={iconSlotRef} style={styles.iconSlot} onLayout={(event) => onTabLayout(tab.route, 'icon', event, iconSlotRef.current)} testID={`bottom-tab-icon-slot-${tab.route}`}>
            {tab.route === 'profile'
              ? <View ref={avatarFrameRef} onLayout={(event) => onTabLayout(tab.route, 'avatar', event, avatarFrameRef.current)} style={[styles.avatarFrame, focused && { borderColor: theme.colors.text }]}><View ref={avatarVisualRef} onLayout={(event) => onTabLayout(tab.route, 'avatarVisual', event, avatarVisualRef.current)} style={styles.avatarVisual}><Avatar uid={userUid} uri={avatarUrl} label={userLabel} size={24} /></View></View>
              : <View ref={iconVisualRef} onLayout={(event) => onTabLayout(tab.route, 'iconVisual', event, iconVisualRef.current)} style={styles.symbolVisual}>
                {tab.route === 'active-syndrome'
                  ? <ActiveTabDocumentHeart color={color} focused={focused} />
                  : Platform.OS === 'android'
                    ? <TabGlyph route={tab.route} focused={focused} color={color} />
                    : <SymbolView name={{ ios: iosName as SFSymbol, android: androidName, web: androidName }} weight={focused ? 'semibold' : 'regular'} tintColor={color} size={23} fallback={<Text style={{ color, fontSize: 20 }}>•</Text>} />}
              </View>}
          </View>
          <Text ref={labelRef} onLayout={(event) => onTabLayout(tab.route, 'label', event, labelRef.current)} testID={`bottom-tab-label-${tab.route}`} numberOfLines={1} style={[styles.tabLabel, { color, fontWeight: focused ? '600' : '400' }]}>{tab.label}</Text>
        </View>
      </Animated.View>
    </Pressable>
  </GestureDetector>
}

export function AppTabBar({ state, navigation, insets }: BottomTabBarProps) {
  const theme = useAppTheme()
  const systemInsets = useSafeAreaInsets()
  const { user } = useAuth()
  const { dispatch } = useTabInteraction()
  const { open, close, dismiss, isOpen, prepareGestureOpen, setSnapFromGesture } = useEcenterCenter()
  const reduceMotion = useReduceMotion()
  const heightCallback = useContext(BottomTabBarHeightCallbackContext)
  const indicatorX = useSharedValue(-1000)
  const indicatorY = useSharedValue(0)
  const indicatorWidth = useSharedValue(21)
  const selectedRoute = state.routes[state.index]?.name
  const selectedIndex = tabs.findIndex((tab) => tab.route === selectedRoute)
  const selectedTab = selectedIndex >= 0 ? tabs[selectedIndex] : null
  const [cellCenters, setCellCenters] = useState<Partial<Record<VisibleRoute, number>>>({})
  const [rowWidth, setRowWidth] = useState(0)
  const [barFrame, setBarFrame] = useState<HorizontalFrame | null>(null)
  const [rowFrame, setRowFrame] = useState<HorizontalFrame | null>(null)
  const [tabGeometry, setTabGeometry] = useState<Partial<Record<VisibleRoute, TabGeometry>>>({})
  const barRef = useRef<View>(null)
  const rowRef = useRef<View>(null)
  const indicatorRef = useRef<View>(null)
  const diagnosticSignature = useRef('')
  const bottomInset = Math.max(insets.bottom, systemInsets.bottom)

  const setLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height
    heightCallback?.(height)
    barRef.current?.measureInWindow((x, y, width, measuredHeight) => {
      setBarFrame((current) => current?.x === x && current.y === y && current.width === width && current.height === measuredHeight ? current : { x, y, width, height: measuredHeight })
    })
  }, [heightCallback])
  const setRowLayout = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width
    setRowWidth((current) => current === width ? current : width)
    rowRef.current?.measureInWindow((x, y, measuredWidth, measuredHeight) => {
      setRowFrame((current) => current?.x === x && current.y === y && current.width === measuredWidth && current.height === measuredHeight ? current : { x, y, width: measuredWidth, height: measuredHeight })
    })
  }, [])
  const onTabLayout = useCallback((route: VisibleRoute, part: LayoutPart, event: LayoutChangeEvent, target: MeasurableTarget) => {
    const { x, width } = event.nativeEvent.layout
    if (part === 'cell') {
      const center = x + width / 2
      setCellCenters((current) => current[route] === center ? current : { ...current, [route]: center })
    }
    target?.measureInWindow((windowX, windowY, windowWidth, windowHeight) => {
      setTabGeometry((current) => {
        const previous = current[route]?.[part]
        if (previous?.x === windowX && previous.y === windowY && previous.width === windowWidth && previous.height === windowHeight) return current
        return { ...current, [route]: { ...current[route], [part]: { x: windowX, y: windowY, width: windowWidth, height: windowHeight } } }
      })
    })
  }, [])

  useEffect(() => {
    if (rowWidth <= 0 || !barFrame || !rowFrame || !tabs.every(({ route }) => {
      const measurement = tabGeometry[route]
      return measurement?.cell && measurement.content && measurement.icon && measurement.label
        && (route === 'profile' ? measurement.avatar && measurement.avatarVisual : measurement.iconVisual)
    })) return

    const cells = tabs.map(({ route }, index) => {
      const measurement = tabGeometry[route] as TabGeometry
      const cell = measurement.cell as HorizontalFrame
      const icon = measurement.icon as HorizontalFrame
      const label = measurement.label as HorizontalFrame
      const cellCenter = cell.x + cell.width / 2
      const iconCenter = icon.x + icon.width / 2
      const iconVisual = measurement.iconVisual || measurement.avatarVisual
      const iconVisualCenter = iconVisual ? iconVisual.x + iconVisual.width / 2 : undefined
      const labelCenter = label.x + label.width / 2
      const avatar = measurement.avatar
      const avatarCenter = avatar ? avatar.x + avatar.width / 2 : undefined
      const avatarVisual = measurement.avatarVisual
      const avatarVisualCenter = avatarVisual ? avatarVisual.x + avatarVisual.width / 2 : undefined
      const expectedCenter = barFrame.x + barFrame.width * (index + 0.5) / tabs.length
      return {
        index,
        route,
        x: cell.x,
        width: cell.width,
        top: cell.y,
        height: cell.height,
        centerX: cellCenter,
        expectedCenterX: expectedCenter,
        cellErrorDp: Math.abs(cellCenter - expectedCenter),
        deltaCellDp: cellCenter - expectedCenter,
        iconSlotCenterX: iconCenter,
        iconSlotFrame: icon,
        deltaIconSlotDp: iconCenter - cellCenter,
        iconVisualCenterX: iconVisualCenter,
        iconVisualFrame: iconVisual,
        deltaIconVisualDp: iconVisualCenter === undefined ? undefined : iconVisualCenter - cellCenter,
        labelCenterX: labelCenter,
        labelFrame: label,
        deltaLabelDp: labelCenter - cellCenter,
        avatarCenterX: avatarCenter,
        avatarFrame: avatar,
        deltaAvatarDp: avatarCenter === undefined ? undefined : avatarCenter - cellCenter,
        avatarVisualCenterX: avatarVisualCenter,
        deltaAvatarVisualDp: avatarVisualCenter === undefined ? undefined : avatarVisualCenter - cellCenter,
      }
    })
    const leftInset = rowFrame.x - barFrame.x
    const rightInset = barFrame.x + barFrame.width - (rowFrame.x + rowFrame.width)
    const rowWidthError = Math.abs(rowFrame.width - barFrame.width)
    const signature = JSON.stringify({ barFrame, rowFrame, rowWidth, cells })
    if (signature === diagnosticSignature.current) return
    diagnosticSignature.current = signature
    const maxCenterErrorDp = Math.max(...cells.flatMap((cell) => [cell.cellErrorDp, Math.abs(cell.deltaIconSlotDp), Math.abs(cell.deltaIconVisualDp || 0), Math.abs(cell.deltaLabelDp), Math.abs(cell.deltaAvatarDp || 0), Math.abs(cell.deltaAvatarVisualDp || 0)]))
    logQaDiagnostic('BOTTOM TAB GEOMETRY', {
      screenWidth: Dimensions.get('window').width,
      bar: { left: barFrame.x, top: barFrame.y, width: barFrame.width, height: barFrame.height, centerX: barFrame.x + barFrame.width / 2 },
      row: { left: rowFrame.x, top: rowFrame.y, width: rowFrame.width, height: rowFrame.height, centerX: rowFrame.x + rowFrame.width / 2, leftInset, rightInset, widthError: rowWidthError },
      horizontalPadding: 0,
      bottomSafeAreaAffectsX: false,
      maximumCenterErrorDp: maxCenterErrorDp,
      withinHalfDp: maxCenterErrorDp <= 0.5 && Math.abs(leftInset) <= 0.5 && Math.abs(rightInset) <= 0.5 && rowWidthError <= 0.5,
      iconVisualMeasurement: 'native view frame; compare screenshot for glyph ink optical center',
      home: {
        screenCenterX: barFrame.x + barFrame.width / 2,
        cellCenterX: cells[2]?.centerX,
        iconCenterX: cells[2]?.iconVisualCenterX,
        labelCenterX: cells[2]?.labelCenterX,
        indicatorTargetCenterX: cells[2]?.centerX,
      },
      profileAvatar: {
        cellCenterX: cells[4]?.centerX,
        avatarCenterX: cells[4]?.avatarCenterX,
        avatarVisualCenterX: cells[4]?.avatarVisualCenterX,
      },
      cells,
    })
  }, [barFrame, rowFrame, rowWidth, tabGeometry])

  const reportIndicatorGeometry = useCallback((route: VisibleRoute) => {
    const cell = tabGeometry[route]?.cell
    if (!cell) return
    indicatorRef.current?.measureInWindow((x, y, width, height) => {
      const indicatorCenterX = x + width / 2
      const cellCenterX = cell.x + cell.width / 2
      const indicatorCenterErrorDp = Math.abs(indicatorCenterX - cellCenterX)
      logQaDiagnostic('BOTTOM TAB INDICATOR GEOMETRY', {
        route,
        indicatorFrame: { x, y, width, height },
        indicatorCenterX,
        cellCenterX,
        deltaIndicatorDp: indicatorCenterX - cellCenterX,
        indicatorCenterErrorDp,
        withinHalfDp: indicatorCenterErrorDp <= 0.5,
      })
    })
  }, [tabGeometry])

  useEffect(() => {
    if (!selectedTab) return
    const center = cellCenters[selectedTab.route]
    if (center === undefined) return
    const route = selectedTab.route
    indicatorX.value = withTiming(center, { duration: reduceMotion ? 0 : 230, easing: Easing.out(Easing.cubic) }, (finished) => {
      'worklet'
      if (finished) scheduleOnRN(reportIndicatorGeometry, route)
    })
  }, [cellCenters, indicatorX, reduceMotion, reportIndicatorGeometry, selectedTab])

  useEffect(() => {
    cancelAnimation(indicatorY)
    if (selectedTab?.route === 'home' && !isOpen && !reduceMotion) {
      indicatorY.value = withRepeat(withSequence(
        withTiming(-2, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
      ), -1, false)
    } else indicatorY.value = withTiming(0, { duration: reduceMotion ? 0 : 120 })
    return () => cancelAnimation(indicatorY)
  }, [indicatorY, isOpen, reduceMotion, selectedTab?.route])

  const indicatorStyle = useAnimatedStyle(() => ({
    width: indicatorWidth.value,
    transform: [{ translateX: indicatorX.value - indicatorWidth.value / 2 }, { translateY: indicatorY.value }],
  }))
  const snapHomeSwipe = useCallback((snap: 'closed' | 'half' | 'full') => {
    setSnapFromGesture(snap)
    if (snap !== 'closed') {
      if (selectedRoute !== 'home') navigation.navigate('home')
      prepareGestureOpen()
    }
  }, [navigation, prepareGestureOpen, selectedRoute, setSnapFromGesture])

  const handleTabAction = useCallback((routeName: string, action: 'single' | 'double') => {
    const route = state.routes.find((entry) => entry.name === routeName)
    if (!route) return
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
    if (event.defaultPrevented) return
    const active = state.routes[state.index]?.name === routeName

    if (isOpen) {
      if (action === 'double' && routeName === 'home') {
        if (!active) navigation.navigate('home')
        open()
      } else if (!active && routeName !== 'home') dismiss()
      else close()
      if (!active) navigation.navigate(routeName)
      return
    }

    if (!active) {
      navigation.navigate(routeName)
      if (action === 'double' && routeName === 'home') open()
      return
    }
    if (routeName === 'home' && action === 'double') {
      open()
      return
    }
    dispatch(routeName, action === 'double' ? 'doublePress' : 'reselect')
  }, [close, dismiss, dispatch, isOpen, navigation, open, state.index, state.routes])

  const tabItems = useMemo(() => tabs.map((tab) => ({
    tab,
    focused: selectedRoute === tab.route,
  })), [selectedRoute])

  return <View ref={barRef} onLayout={setLayout} style={[styles.bar, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border }]}>
    <EasMusicMiniPlayer />
    <View ref={rowRef} onLayout={setRowLayout} style={[styles.contentArea, { height: theme.spacing.tabContentHeight }]}>
      {selectedTab ? <Animated.View ref={indicatorRef} pointerEvents="none" testID="bottom-tab-active-indicator" style={[styles.indicator, { backgroundColor: theme.colors.text }, indicatorStyle]} /> : null}
      {tabItems.map(({ tab, focused }) => <TabButton
        key={tab.route}
        tab={tab}
        focused={focused}
        reduceMotion={reduceMotion}
        isCenterOpen={isOpen}
        userUid={user?.uid}
        userLabel={user?.nickname}
        avatarUrl={user?.avatarUrl}
        indicatorY={indicatorY}
        indicatorWidth={indicatorWidth}
        onTabLayout={onTabLayout}
        canSwipeHome={tab.route === 'home'}
        onSingle={() => handleTabAction(tab.route, 'single')}
        onDouble={() => handleTabAction(tab.route, 'double')}
        onSwipeSnap={snapHomeSwipe}
      />)}
    </View>
    <View pointerEvents="none" testID="bottom-tab-safe-area" style={{ height: bottomInset }} />
  </View>
}

const styles = StyleSheet.create({
  bar: { zIndex: 10, width: '100%', alignSelf: 'stretch', marginHorizontal: 0, paddingHorizontal: 0, borderTopWidth: StyleSheet.hairlineWidth, justifyContent: 'flex-start' },
  contentArea: { width: '100%', left: 0, right: 0, marginHorizontal: 0, paddingHorizontal: 0, flexDirection: 'row', alignItems: 'stretch', position: 'relative' },
  tabButton: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  tabContent: { flex: 1, width: '100%' },
  centerContainer: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', gap: 1 },
  iconSlot: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  symbolVisual: { width: 23, height: 23, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { width: '100%', fontSize: 10, lineHeight: 14, textAlign: 'center' },
  indicator: { position: 'absolute', zIndex: 1, left: 0, top: 4, width: 21, height: 3, borderRadius: 2 },
  avatarFrame: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  avatarVisual: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
})
