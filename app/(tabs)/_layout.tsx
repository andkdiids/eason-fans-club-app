import { Tabs } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Text, type ColorValue } from 'react-native'
import { useAppTheme } from '@/src/theme'

function tabIcon(name: 'home' | 'notifications' | 'person', color: ColorValue, size: number) {
  return <SymbolView name={{ ios: name === 'home' ? 'house' : name === 'person' ? 'person' : 'bell', android: name, web: name }} tintColor={color} size={size} fallback={<Text style={{ color, fontSize: size }}>•</Text>} />
}

export default function TabLayout() {
  const theme = useAppTheme()
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border },
      }}
    >
      <Tabs.Screen name="index" options={{ title: '广场', tabBarLabel: '广场', tabBarIcon: ({ color, size }) => tabIcon('home', color, size) }} />
      <Tabs.Screen name="notifications" options={{ title: '通知', tabBarLabel: '通知', tabBarIcon: ({ color, size }) => tabIcon('notifications', color, size) }} />
      <Tabs.Screen name="profile" options={{ title: '我的', tabBarLabel: '我的', tabBarIcon: ({ color, size }) => tabIcon('person', color, size) }} />
    </Tabs>
  )
}
