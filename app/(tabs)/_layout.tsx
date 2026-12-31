import { Tabs } from 'expo-router'
import { AppTabBar } from '@/src/components/AppTabBar'
import { usePostReviewLayoutPreload } from '@/src/components/usePostReviewAccess'
import { EcenterProvider } from '@/src/components/EcenterSheet'
import { TabInteractionProvider } from '@/src/components/TabInteractionContext'
import { useAppTheme } from '@/src/theme'

export default function TabLayout() {
  const theme = useAppTheme()
  usePostReviewLayoutPreload()
  return <TabInteractionProvider>
    <EcenterProvider>
      <Tabs
        initialRouteName="home"
        tabBar={(props) => <AppTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: theme.colors.background },
          tabBarStyle: { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border, borderTopWidth: 0 },
        }}
      >
        <Tabs.Screen name="easmusic" options={{ title: 'EasMusic', tabBarLabel: 'EasMusic' }} />
        <Tabs.Screen name="index" options={{ title: 'E院广场', tabBarLabel: 'E院广场' }} />
        <Tabs.Screen name="home" options={{ title: '首页', tabBarLabel: '首页' }} />
        <Tabs.Screen name="active-syndrome" options={{ title: '活跃症', tabBarLabel: '活跃症' }} />
        <Tabs.Screen name="profile" options={{ title: '我的', tabBarLabel: '我的' }} />
        <Tabs.Screen name="center" options={{ href: null, title: 'E院中心' }} />
        <Tabs.Screen name="notifications" options={{ href: null, title: '通知' }} />
      </Tabs>
    </EcenterProvider>
  </TabInteractionProvider>
}
