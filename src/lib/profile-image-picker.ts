import * as ImagePicker from 'expo-image-picker'
import { File } from 'expo-file-system'
import { profileApi } from '@/src/api/profile'

/** Called only from an explicit image-change action; ownership is checked after the picker and before/after upload. */
export async function pickAndUploadProfileImage(kind: 'avatar' | 'background', isCurrent: () => boolean, onUploading: () => void): Promise<string | null> {
  if (!isCurrent()) return null
  const selection = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsEditing: true,
    aspect: kind === 'avatar' ? [1, 1] : [16, 9], quality: 0.9,
  })
  if (!isCurrent() || selection.canceled || !selection.assets[0]) return null
  onUploading()
  const asset = selection.assets[0]
  const form = new FormData()
  form.append('kind', kind)
  form.append('file', new File(asset.uri), asset.fileName || `${kind}.jpg`)
  if (!isCurrent()) return null
  const response = await profileApi.uploadProfileImage(form)
  return isCurrent() ? response.url : null
}
