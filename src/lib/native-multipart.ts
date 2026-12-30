/** Expo SDK 57's default fetch serializes File/bytes-capable parts, not legacy RN URI-only objects.
 * Keep the URI and explicit metadata for the RN fallback, but let Expo read the exact file bytes.
 * The non-enumerable method is omitted by React Native's getParts() projection.
 */
export function appendNativeMultipartFile(form: FormData, field: string, uri: string, filename: string, mimeType: string) {
  const name = filename.trim()
  const type = mimeType.trim()
  if (!name || /[\r\n]/.test(name) || !/^[a-z0-9][a-z0-9.+_-]*\/[a-z0-9][a-z0-9.+_-]*$/i.test(type)) throw Error('Invalid upload metadata')
  const part = { uri, name, type }
  Object.defineProperty(part, 'bytes', { value: async () => { const { File } = await import('expo-file-system'); return new File(uri).bytes() }, enumerable: false })
  form.append(field, part as unknown as Blob)
}
