import { Image, type ImageProps } from 'react-native'
import { useAuth } from '@/src/auth/AuthProvider'
import { apiClient } from '@/src/api/client'
import { scopedPostCoverSource } from '@/src/lib/post-cover'

/** Static list cover only; no video player and no bearer on arbitrary URLs. */
export function ScopedPostCoverImage({ uri, ...props }: Omit<ImageProps, 'source'> & { uri: string }) {
  const { sessionGeneration } = useAuth()
  const source = scopedPostCoverSource(uri, sessionGeneration, apiClient.getAccessToken(), apiClient.getProtectedMediaHeaders())
  return source ? <Image key={sessionGeneration + ':' + source.uri} {...props} source={[source]} /> : null
}
