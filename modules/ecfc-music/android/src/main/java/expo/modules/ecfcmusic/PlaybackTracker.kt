package expo.modules.ecfcmusic

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.media3.common.Player

/** Android sampling adapter; the tested accounting engine is the only duration algorithm. */
class PlaybackTracker(
  private val database: MusicDatabase,
  private val ownerProvider: () -> String?,
  private val playerProvider: () -> Player?,
  private val trackProvider: () -> MusicTrack?,
  private val errorSink: (String?) -> Unit
) {
  private val handler = Handler(Looper.getMainLooper())
  private var running = false
  private var storageHealthy = true
  private val engine = ListeningAccountingEngine(object : AccountingPersistence {
    override fun append(event: AccountingEvent) {
      database.appendListeningEventAndClearCheckpoint(
        event.ownerId, event.source, event.songId, event.seconds,
        event.startedAtMillis, event.endedAtMillis
      )
    }
    override fun saveCheckpoint(sample: AccountingSample, startedAtMillis: Long, accumulatedMillis: Long) {
      val owner = sample.ownerId ?: return
      database.saveCheckpoint(PlaybackCheckpoint(
        owner, sample.source, sample.trackId,
        sample.trackId.takeIf { sample.source == MusicTrack.Source.ONLINE },
        startedAtMillis, accumulatedMillis
      ))
    }
    override fun clearCheckpoint() = database.clearCheckpoint()
  })
  init {
    // The previous process is gone: finalize only its committed samples, never elapsed downtime.
    guarded { database.finalizeCheckpoint() }
  }
  private val sampler = object : Runnable {
    override fun run() {
      if (!running || !storageHealthy) return
      sample()
      if (running && storageHealthy) handler.postDelayed(this, 1_000L)
    }
  }
  fun start() {
    if (running || !storageHealthy || playerProvider()?.isPlaying != true) return
    running = true
    sample()
    handler.postDelayed(sampler, 1_000L)
  }
  fun stop() {
    sample()
    guarded { engine.taskRemoved() }
    running = false
    handler.removeCallbacks(sampler)
  }
  fun onTrackChanged(track: MusicTrack?) {
    sample()
    if (track != null) start()
  }
  fun onPauseOrSeek() {
    sample()
    guarded { engine.pauseOrSeek() }
    if (playerProvider()?.isPlaying != true) {
      running = false
      handler.removeCallbacks(sampler)
    }
  }
  fun hasStorageError(): Boolean = !storageHealthy
  private fun sample() = guarded {
    val player = playerProvider()
    val track = trackProvider()
    engine.sample(AccountingSample(
      ownerId = ownerProvider(), trackId = track?.id.orEmpty(),
      source = track?.source ?: MusicTrack.Source.LOCAL,
      playing = track != null && player?.isPlaying == true,
      ready = player?.playbackState == Player.STATE_READY,
      elapsedMillis = SystemClock.elapsedRealtime(), wallMillis = System.currentTimeMillis(),
      isLoading = player?.isLoading == true
    ))
  }
  private fun guarded(operation: () -> Unit) {
    if (!storageHealthy) return
    try { operation() } catch (_: Exception) {
      storageHealthy = false
      running = false
      handler.removeCallbacksAndMessages(null)
      errorSink("STATS_STORAGE_ERROR")
    }
  }
}
