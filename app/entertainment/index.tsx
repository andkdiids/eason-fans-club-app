import { ScrollView } from 'react-native'
import { useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { EntertainmentCard, EntertainmentTitle } from '@/src/components/entertainment/EntertainmentUi'

export default function EntertainmentHomeScreen() {
  const router = useRouter()
  return <Screen edges={['bottom']}><ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
    <EntertainmentTitle title="娱乐天空" subtitle="所有题目、分数、生命与名次均由 E 院服务端判定。" />
    <EntertainmentCard title="听听" description="听前奏猜歌 · 简单、进阶、困难、专家四种模式" onPress={() => router.push('/entertainment/listen/index')} />
    <EntertainmentCard title="忘记歌词" description="只收录你在听听中答错的歌曲" onPress={() => router.push('/entertainment/listen/mistakes')} />
    <EntertainmentCard title="排行榜" description="听听榜与统一娱乐榜" onPress={() => router.push('/entertainment/rankings')} />
    <EntertainmentCard title="更多玩法" description="想听、粤语残片、防不胜防、1v1 与卧底巨星将在后续阶段接入" disabled />
  </ScrollView></Screen>
}
