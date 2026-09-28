import { Asset, requestPermissionsAsync } from 'expo-media-library'

export async function savePngToPhotoLibrary(uri: string) {
  const permission = await requestPermissionsAsync(true, ['photo'])
  if (permission.status !== 'granted') throw new Error('需要照片写入权限，才能保存作品到系统相册。')
  return Asset.create(uri)
}
