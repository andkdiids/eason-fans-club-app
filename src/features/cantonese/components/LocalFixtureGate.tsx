import { View } from 'react-native'
import { CantonesePage, PageHeader, StatusLine } from './ui'

export function isLocalCantoneseFixtureEnabled() {
  return typeof __DEV__ !== 'undefined' && __DEV__
}

export function LocalFixtureUnavailable() {
  return (
    <CantonesePage>
      <PageHeader title="粤语课程" />
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <StatusLine>此本地课程仅供开发与内容测试。正式课程请从粤语课程入口进入。</StatusLine>
      </View>
    </CantonesePage>
  )
}
