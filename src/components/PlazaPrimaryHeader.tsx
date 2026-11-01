import { useCallback, useEffect, useMemo, useState } from 'react'
import { Animated, Modal, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useRouter } from 'expo-router'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import Reanimated, { interpolateColor, useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { useAppTheme } from '@/src/theme'

export type PlazaPrimaryMode = 'friends' | 'recommend' | 'latest'

const primaryModes: { key: PlazaPrimaryMode; label: string }[] = [
  { key: 'friends', label: '好友' },
  { key: 'recommend', label: '推荐' },
  { key: 'latest', label: '最新' },
]

const AnimatedText = Reanimated.createAnimatedComponent(Text)

function AnimatedModeLabel({ label, index, pagerProgress, activeColor, inactiveColor, fontWeight }: {
  label: string
  index: number
  pagerProgress: SharedValue<number>
  activeColor: string
  inactiveColor: string
  fontWeight: '400' | '600'
}) {
  const style = useAnimatedStyle(() => {
    const distance = Math.min(1, Math.abs(pagerProgress.value - index))
    return {
      color: interpolateColor(distance, [0, 1], [activeColor, inactiveColor]),
      opacity: 1 - distance * 0.22,
    }
  }, [activeColor, inactiveColor, index])

  return <AnimatedText style={[styles.modeLabel, { fontWeight }, style]}>{label}</AnimatedText>
}

export function PlazaPrimaryHeader({ mode, onModeChange, onScrollToTop, pagerProgress }: {
  mode: PlazaPrimaryMode
  onModeChange: (mode: PlazaPrimaryMode) => void
  onScrollToTop: () => void
  pagerProgress: SharedValue<number>
}) {
  const theme = useAppTheme()
  const router = useRouter()
  const { width: screenWidth } = useWindowDimensions()
  const [centerWidth, setCenterWidth] = useState(0)
  const [drawerVisible, setDrawerVisible] = useState(false)
  const drawerWidth = Math.min(320, screenWidth * 0.82)
  const [drawerX] = useState(() => new Animated.Value(-drawerWidth))

  useEffect(() => {
    if (!drawerVisible) return
    drawerX.setValue(-drawerWidth)
    Animated.spring(drawerX, { toValue: 0, useNativeDriver: true, damping: 24, stiffness: 240, mass: 0.85 }).start()
  }, [drawerVisible, drawerWidth, drawerX])

  const closeDrawer = useCallback(() => {
    Animated.timing(drawerX, { toValue: -drawerWidth, duration: 180, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setDrawerVisible(false)
    })
  }, [drawerWidth, drawerX])

  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => gesture.dx < -5 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderMove: (_event, gesture) => drawerX.setValue(Math.max(-drawerWidth, Math.min(0, gesture.dx))),
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dx < -drawerWidth * 0.28 || gesture.vx < -0.55) closeDrawer()
      else Animated.spring(drawerX, { toValue: 0, useNativeDriver: true, damping: 24, stiffness: 240, mass: 0.85 }).start()
    },
    onPanResponderTerminate: () => Animated.spring(drawerX, { toValue: 0, useNativeDriver: true, damping: 24, stiffness: 240, mass: 0.85 }).start(),
  }), [closeDrawer, drawerWidth, drawerX])

  const indicatorStyle = useAnimatedStyle(() => {
    const progress = Math.max(0, Math.min(primaryModes.length - 1, pagerProgress.value))
    const tabWidth = centerWidth / primaryModes.length
    return { transform: [{ translateX: tabWidth * progress + (tabWidth - 20) / 2 }] }
  }, [centerWidth])

  return <>
    <Pressable
      accessibilityRole="header"
      accessibilityLabel="广场顶部，点击返回帖子顶部"
      onPress={onScrollToTop}
      style={[styles.header, { backgroundColor: theme.colors.background }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="打开侧边栏"
        onPress={(event) => { event.stopPropagation(); setDrawerVisible(true) }}
        style={styles.actionSlot}
        testID="plaza-menu-button"
      >
        <View style={styles.actionGlyph}>
          <SymbolView name={{ ios: 'line.3.horizontal', android: 'menu', web: 'menu' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.text} size={23} />
        </View>
      </Pressable>
      <View style={styles.centerNav} onLayout={(event) => setCenterWidth(event.nativeEvent.layout.width)}>
        {primaryModes.map((item) => {
          const active = item.key === mode
          return <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={(event) => { event.stopPropagation(); onModeChange(item.key) }}
            style={styles.modeTab}
            testID={`plaza-primary-${item.key}`}
          >
            <AnimatedModeLabel
              label={item.label}
              index={primaryModes.findIndex((mode) => mode.key === item.key)}
              pagerProgress={pagerProgress}
              activeColor={theme.colors.text}
              inactiveColor={theme.colors.textMuted}
              fontWeight={active ? '600' : '400'}
            />
          </Pressable>
        })}
        <Reanimated.View pointerEvents="none" style={[styles.indicator, { backgroundColor: theme.colors.accent }, indicatorStyle]} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="搜索帖子"
        onPress={(event) => { event.stopPropagation(); router.push('/search') }}
        style={styles.actionSlot}
        testID="plaza-search-button"
      >
        <View style={styles.actionGlyph}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.text} size={23} />
        </View>
      </Pressable>
    </Pressable>

    <Modal visible={drawerVisible} transparent animationType="none" statusBarTranslucent onRequestClose={closeDrawer}>
      <View style={styles.drawerRoot}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭侧边栏" style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlay }]} onPress={closeDrawer} />
        <Animated.View
          testID="plaza-empty-drawer-shell"
          {...panResponder.panHandlers}
          style={[styles.drawer, { width: drawerWidth, backgroundColor: theme.colors.surface, borderTopRightRadius: theme.radius.modal, borderBottomRightRadius: theme.radius.modal, paddingTop: 12 }, { transform: [{ translateX: drawerX }] }]}
        >
          <View style={styles.drawerHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel="关闭侧边栏" onPress={closeDrawer} hitSlop={10} style={styles.closeButton}>
              <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.textMuted} size={18} />
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  </>
}

const styles = StyleSheet.create({
  header: { height: 50, width: '100%', flexDirection: 'row', alignItems: 'center' },
  actionSlot: { width: 48, height: 48, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  actionGlyph: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: 1 }] },
  centerNav: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  modeTab: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  modeLabel: { fontSize: 15, lineHeight: 21 },
  indicator: { position: 'absolute', bottom: 5, left: 0, width: 20, height: 2, borderRadius: 1 },
  drawerRoot: { flex: 1, flexDirection: 'row' },
  drawer: { height: '100%', overflow: 'hidden' },
  drawerHeader: { height: 44, paddingHorizontal: 16, alignItems: 'flex-end', justifyContent: 'center' },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
})
