import { useCallback, useRef } from 'react'
import { Alert } from 'react-native'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { pickAndUploadProfileImage } from '@/src/lib/profile-image-picker'

export type ProfileAvatarAction = { text: string; onPress?: () => void }

/** Both the displayed account and the captured API session must still be current when an action runs. */
export function useProfileAvatarActions(enabled: boolean, onEdit: () => void, onRefresh: () => void, present: (actions: ProfileAvatarAction[]) => void) {
  const generation = apiClient.getSessionGeneration()
  const picker = useRef<number | null>(null)
  return useCallback(() => {
    const isCurrent = () => generation === apiClient.getSessionGeneration()
    if (!enabled || !isCurrent() || picker.current === generation) return
    present([
      { text: '编辑资料', onPress: () => { if (isCurrent()) onEdit() } },
      { text: '更换头像', onPress: () => {
        if (!isCurrent() || picker.current === generation) return
        picker.current = generation
        void pickAndUploadProfileImage('avatar', isCurrent, () => {})
          .then(url => { if (url && isCurrent()) onRefresh() })
          .catch(cause => { if (isCurrent()) Alert.alert('头像更换失败', getUserFacingErrorMessage(cause, '请稍后重试')) })
          .finally(() => { if (picker.current === generation) picker.current = null })
      } },
      { text: '取消' },
    ])
  }, [enabled, generation, onEdit, onRefresh, present])
}
