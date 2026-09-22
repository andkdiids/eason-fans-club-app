import { Tabs } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Text, type ColorValue } from 'react-native'
import { EcenterProvider, EcenterTabButton } from '@/src/components/EcenterSheet'
import { useAppTheme } from '@/src/theme'

function tabIcon(name: 'home' | 'forum' | 'music' | 'person', color: ColorValue, size: number) {
  const iosName = name === 'home' ? 'house' : name === 'person' ? 'person' : name === 'forum' ? 'bubble.left.and.bubble.right' : 'music.note'
  const androidName = name === 'music' ? 'music_note' : name
  return <SymbolView name={{ ios: iosName, android: androidName, web: androidName }} tintColor={color} size={size} fallback={<Text style={{ color, fontSize: size }}>•</Text>} />
}

export default function TabLayout() {
  const theme = useAppTheme()
  return <EcenterProvider>
    <Tabs
      initialRouteName="home"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border, minHeight: 62 },
        tabBarItemStyle: { flex: 1, minWidth: 0, paddingVertical: 0 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700', lineHeight: 14, marginTop: 0 },
        tabBarIconStyle: { height: 24, marginBottom: 2 },
      }}
    >
      <Tabs.Screen name="home" options={{ title: '首页', tabBarLabel: '首页', tabBarIcon: ({ color, size }) => tabIcon('home', color, size) }} />
      <Tabs.Screen name="index" options={{ title: 'E院广场', tabBarLabel: 'E院广场', tabBarIcon: ({ color, size }) => tabIcon('forum', color, size) }} />
      <Tabs.Screen name="center" options={{ title: 'E院中心', tabBarLabel: 'E院中心', tabBarButton: (props) => <EcenterTabButton onLongPress={props.onLongPress || undefined} style={props.style} testID={props.testID} /> }} />
      <Tabs.Screen name="easmusic" options={{ title: 'EasMusic', tabBarLabel: 'EasMusic', tabBarIcon: ({ color, size }) => tabIcon('music', color, size) }} />
      <Tabs.Screen name="profile" options={{ title: '我的', tabBarLabel: '我的', tabBarIcon: ({ color, size }) => tabIcon('person', color, size) }} />
      <Tabs.Screen name="notifications" options={{ href: null, title: '通知', tabBarLabel: '通知' }} />
    </Tabs>
  </EcenterProvider>
}
