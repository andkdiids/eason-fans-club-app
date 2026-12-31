import { useCallback, useEffect, useState } from 'react'
import { publicImageCacheName, type PublicImageCacheClass } from './public-image-cache-policy'
import { loadPublicImage, peekPublicImage, retainPublicImage } from './public-image-cache'

/** Only call from a currently authorized public image DTO; no cache-only discovery. */
export function usePublicCachedImage(kind: PublicImageCacheClass, uri: string | null) {
  const eligible = Boolean(uri && publicImageCacheName(uri, kind))
  const [resolved, setResolved] = useState<{ uri: string; local: string | null } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const cached = eligible && uri ? peekPublicImage(kind, uri) : null
  const local = failed === uri ? null : cached || (resolved?.uri === uri ? resolved.local : null)
  useEffect(() => {
    if (!uri || !eligible || failed === uri) return
    let active = true; const release = retainPublicImage(kind, uri)
    if (!cached && resolved?.uri !== uri) void loadPublicImage(kind, uri).then(value => { if (active) setResolved({ uri, local: value }) })
    return () => { active = false; release() }
  }, [kind, uri, eligible, failed, cached, resolved?.uri])
  const failCached = useCallback(() => { if (local && uri) { setFailed(uri); return true } return false }, [local, uri])
  const displayUri = local || (!eligible || failed === uri || resolved?.uri === uri ? uri : null)
  return { displayUri, failCached, local: Boolean(local) }
}
