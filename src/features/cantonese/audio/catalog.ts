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

export function resolveLocalCourseAudio(audioId: string): Exclude<LocalCourseAudioAsset, null> | null {
  return Object.prototype.hasOwnProperty.call(LOCAL_COURSE_AUDIO, audioId)
    ? LOCAL_COURSE_AUDIO[audioId]
    : null
}

export function isLocalCourseAudioAvailable(audioId: string) {
  return resolveLocalCourseAudio(audioId) !== null
}
