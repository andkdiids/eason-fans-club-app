export type LocalCourseAudioAsset = string | number | {
  uri?: string
  assetId?: number
  headers?: Record<string, string>
  name?: string
} | null

export const LOCAL_COURSE_AUDIO: Record<string, LocalCourseAudioAsset> = {
  'life.greeting.hello': null,
  'life.greeting.morning': null,
  'life.greeting.bye': null,
  'life.pronoun.i': null,
  'life.pronoun.you': null,
  'life.pronoun.he': null,
  'life.pronoun.you-plural': null,
  'life.introduction.my-name': null,
  'life.introduction.ask-name': null,
  'life.introduction.what': null,
  'life.introduction.name': null,
  'life.introduction.you-then': null,
  'life.confirmation.is': null,
  'life.confirmation.is-not': null,
  'life.confirmation.is-question': null,
  'life.confirmation.ask-xiaoming': null,
  'life.confirmation.not-xiaoming': null,
  'life.confirmation.i-am-xiaoming': null,
}

function bundledV2Audio() {
  // Keep Node unit tests independent of Metro's .mp3 loader while the literal
  // module require remains statically discoverable by Metro.
  if (typeof navigator === 'undefined' || navigator.product !== 'ReactNative') return null
  try {
    // Metro requires a literal require here to bundle all referenced MP3 assets.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('./local-v2-manifest').LOCAL_CANTONESE_V2_AUDIO as Record<string, { asset: number }>
  } catch {
    return null
  }
}

export function resolveLocalCourseAudio(audioId: string): Exclude<LocalCourseAudioAsset, null> | null {
  if (Object.prototype.hasOwnProperty.call(LOCAL_COURSE_AUDIO, audioId) && LOCAL_COURSE_AUDIO[audioId] !== null) {
    return LOCAL_COURSE_AUDIO[audioId]
  }
  return bundledV2Audio()?.[audioId]?.asset ?? null
}

export function isLocalCourseAudioAvailable(audioId: string) {
  return resolveLocalCourseAudio(audioId) !== null
}
