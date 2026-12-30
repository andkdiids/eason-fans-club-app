import { useEffect, useState } from 'react'
import { resolveMediaUrl } from '@/src/lib/media-url'
import type { SkImage } from '@shopify/react-native-skia'
import { acquireBadgeSkiaImage, resolveBadgeImageUri, retainBadgeImageSource } from '@/src/lib/angel-gift-image-cache'

export function useBadgeImageUri(imageUrl: string | null, priority: 'result' | 'visible' = 'visible') {
  const [state, setState] = useState<{ uri: string | null; diskHit: boolean; bytes: number; elapsedMs: number; error: boolean; attempt: number }>({ uri: null, diskHit: false, bytes: 0, elapsedMs: 0, error: false, attempt: 0 })
  useEffect(() => {
    let active = true
    setState((current) => ({ uri: null, diskHit: false, bytes: 0, elapsedMs: 0, error: false, attempt: current.attempt }))
    const source = resolveMediaUrl(imageUrl)
    if (!source) return () => { active = false }
    const release = retainBadgeImageSource(source)
    void resolveBadgeImageUri(source, priority, state.attempt > 0).then((result) => {
      if (active) setState((current) => ({ ...current, uri: result.uri, diskHit: result.diskHit, bytes: result.bytes, elapsedMs: result.elapsedMs, error: false }))
    }).catch(() => {
      if (active) setState((current) => ({ ...current, uri: null, diskHit: false, bytes: 0, elapsedMs: 0, error: true }))
    })
    return () => { active = false; release() }
  }, [imageUrl, priority, state.attempt])

  const retry = () => setState((current) => ({ uri: null, diskHit: false, bytes: 0, elapsedMs: 0, error: false, attempt: current.attempt + 1 }))
  return { uri: state.uri, diskHit: state.diskHit, bytes: state.bytes, elapsedMs: state.elapsedMs, error: state.error, retry }
}

export function useBadgeSkiaImage(imageUrl: string | null, priority: 'result' | 'visible' = 'visible') {
  const [attempt, setAttempt] = useState(0)
  const [image, setImage] = useState<SkImage | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    let release: (() => void) | null = null
    setImage(null)
    setError(false)
    const source = resolveMediaUrl(imageUrl)
    if (!source) return () => { active = false }

    void acquireBadgeSkiaImage(source, priority, attempt > 0).then((lease) => {
      release = lease.release
      if (active) setImage(lease.value)
      else lease.release()
    }).catch(() => {
      if (active) setError(true)
    })

    return () => {
      active = false
      release?.()
    }
  }, [attempt, imageUrl, priority])

  const retry = () => setAttempt((current) => current + 1)
  return { image, error, retry }
}
