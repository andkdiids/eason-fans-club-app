export const PUSH_PROJECT_ID_STORAGE_KEY = 'ecfc_push_last_token'

export const NOTIFICATION_CHANNELS = [
  { id: 'ecfc-messages', name: '私信消息', importance: 'HIGH' as const, description: '新的私信与回复提醒' },
  { id: 'ecfc-friends', name: '好友消息', importance: 'HIGH' as const, description: '好友申请与处理结果' },
  { id: 'ecfc-games', name: '游戏通知', importance: 'DEFAULT' as const, description: '顺大师与其他小游戏动态' },
  { id: 'ecfc-system', name: '系统通知', importance: 'DEFAULT' as const, description: '系统公告与重要提醒' },
]

export type NotificationChannelId = (typeof NOTIFICATION_CHANNELS)[number]['id']

export function channelForNotificationType(type: string | undefined): NotificationChannelId {
  switch (type) {
    case 'MESSAGE':
      return 'ecfc-messages'
    case 'FRIEND_REQUEST':
      return 'ecfc-friends'
    case 'BADGE':
      return 'ecfc-games'
    default:
      return 'ecfc-system'
  }
}
