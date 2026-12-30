import { useEffect, useState } from 'react'
import { File, Paths } from 'expo-file-system'
import { randomUUID } from 'expo-crypto'
import { fetch as nativeFetch } from 'expo/fetch'
import { apiClient } from '@/src/api/client'
import { env } from '@/src/config/env'
import { useAuth } from '@/src/auth/AuthProvider'
import { protectedReviewImageUrl, isReviewImageBytes } from '@/src/lib/private-review-media'

const MAX_BYTES = 2 * 1024 * 1024

/** A review-only local file is unique to the current render/session, never a shared URL image cache. */
export function useProtectedReviewImage(candidate: boolean, uri: string | undefined, mediaId: string | undefined) {
  const { sessionGeneration } = useAuth()
  const [retry, setRetry] = useState(0)
  const url = candidate ? protectedReviewImageUrl(uri, env.apiBaseUrl, mediaId) : null
  const key = JSON.stringify([sessionGeneration, url, mediaId, retry])
  const [result, setResult] = useState<{ key: string; uri?: string; failed?: boolean }>()
  useEffect(() => {
    if (!candidate || !url) return
    const generation = apiClient.getSessionGeneration()
    const token = apiClient.getAccessToken()
    let active = true
    let file: File | undefined
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 20_000)
    const current = () => active && !controller.signal.aborted && apiClient.getSessionGeneration() === generation
    const check = () => { if (!current()) throw Error('Review session changed') }
    function removeFile() { if (file?.exists) { try { file.delete() } catch { /* private temporary cache only */ } } }
    void (async () => {
      if (!token) throw Error('No review session')
      check()
      const response = await nativeFetch(url, {
        method: 'GET', headers: { ...apiClient.getProtectedMediaHeaders(), Authorization: 'Bearer ' + token, 'Cache-Control': 'no-store' },
        credentials: 'omit', redirect: 'error', signal: controller.signal,
      })
      check()
      const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
      const length = Number(response.headers.get('content-length') || '0')
      if (!response.ok || response.redirected || response.url !== url || !['image/png','image/jpeg','image/webp'].includes(mime) ||
        !Number.isFinite(length) || length < 0 || length > MAX_BYTES || !response.body) throw Error('Review image unavailable')
      const reader = response.body.getReader()
      const chunks: Uint8Array[] = []
      let count = 0
      try {
        for (;;) {
          check(); const part = await reader.read(); check()
          if (part.done) break
          count += part.value.length
          if (count > MAX_BYTES) throw Error('Review image too large')
          chunks.push(part.value)
        }
      } finally {
        try { await reader.cancel() } catch { /* closed or aborted */ }
        reader.releaseLock()
      }
      if (count < 1 || length && count !== length) throw Error('Review image incomplete')
      const bytes = new Uint8Array(count)
      let offset = 0
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
      if (!isReviewImageBytes(bytes, mime)) throw Error('Invalid review image')
      check()
      const ext = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1]
      file = new File(Paths.cache, 'review-private-' + randomUUID() + '.' + ext)
      file.create()
      file.write(bytes)
      check()
      setResult({ key, uri: file.uri })
    })().catch(() => {
      removeFile()
      if (active && apiClient.getSessionGeneration() === generation) setResult({ key, failed: true })
    }).finally(() => clearTimeout(timer))
    return () => { active = false; clearTimeout(timer); controller.abort(); removeFile() }
  }, [candidate, key, url])
  const valid = result?.key === key ? result : undefined
  return { uri: valid?.uri, failed: candidate && (!url || Boolean(valid?.failed)), pending: candidate && Boolean(url) && !valid, retry: () => setRetry(value => value + 1) }
}
