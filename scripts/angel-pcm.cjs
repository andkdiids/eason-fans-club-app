// Pin the Expo sources before installing the Android CD-preview-only decoded audio tap.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const dir = path.resolve(path.resolve(process.cwd(),'scripts'), '../node_modules/expo-audio/android/src/main/java/expo/modules/audio')
const installed = {
  AudioPlayer:'7e16b13a34520427f99b153b7dd44ae49f0a7bc004928556ce0ba42df35d6cb0',
  AudioModule:'1d794775298932600bcb97c7fb7692b9cb6ca489ae04ded2778ebca377d104de',
}
const hash = source=>crypto.createHash('sha256').update(source).digest('hex')
const pinned = {
  AudioPlayer: '636f4ef70dac17d7490ec5e99aa60d71dc7ce6d7b4b913c501001079d6b8f33e',
  AudioModule: '637fe9bed875e47c3348a1f9623c4e049965efec2ebbe77cff6836c94544177a',
}
for (const [name, digest] of Object.entries(pinned)) {
  const file = path.join(dir, name + '.kt')
  const source = fs.readFileSync(file, 'utf8').replaceAll('\r', '')
  if (hash(source) === installed[name]) continue
  if (crypto.createHash('sha256').update(source).digest('hex') !== digest) throw Error('Review expo-audio before applying CD patch: ' + name)
  const patched = name === 'AudioPlayer' ? source
    .replace('class AudioPlayer(', 'class AudioPlayer internal constructor(')
    .replace('bufferDurationMs: Long = 0', `bufferDurationMs: Long = 0,
  private val deckPcm: DeckPcm? = if (source?.mediaItem?.localConfiguration?.uri?.path?.startsWith("/api/angel-gift/cd-preview/") == true) DeckPcm() else null`)
    .replace('player = ExoPlayer.Builder(context)', 'player = (deckPcm?.let { ExoPlayer.Builder(context, it.renderers(context)) } ?: ExoPlayer.Builder(context))')
    .replace('  fun setSamplingEnabled(', `  fun setDeckPcmEnabled(enabled: Boolean) {
    if (!enabled) deckPcm?.listen(null)
    else deckPcm?.listen { frames -> if (ref.isPlaying) sendAudioSampleUpdate(frames) }
  }

  fun setSamplingEnabled(`)
    .replace('override fun releasePlayer() {', 'override fun releasePlayer() {\n    deckPcm?.listen(null)')
    : source.replace('      Function("setAudioSamplingEnabled")', `      Function("setDeckPcmEnabled") { player: AudioPlayer, enabled: Boolean ->
        runOnMain { player.setDeckPcmEnabled(enabled) }
      }

      Function("setAudioSamplingEnabled")`)
  if (hash(patched) !== installed[name]) throw Error('CD hook missing')
  fs.writeFileSync(file, patched)
}
fs.copyFileSync(path.join(path.resolve(process.cwd(),'scripts'), 'vendor/DeckPcm.kt'), path.join(dir, 'DeckPcm.kt'))
