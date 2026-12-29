import { apiClient } from '@/src/api/client'
import { avatarFrameApi } from '@/src/api/avatar-frames'
import { AvatarFrameStore } from '@/src/lib/avatar-frame-store'
export const avatarFrameStore=new AvatarFrameStore(()=>apiClient.getSessionGeneration(),uids=>avatarFrameApi.equipped(uids))
