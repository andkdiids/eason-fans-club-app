package expo.modules.ecfcmusic

import kotlin.math.floor

/**
 * Pure Kotlin accounting state machine used by the native tracker contract.
 * It intentionally accepts only monotonic elapsed samples; player position,
 * wall-clock differences, and seek deltas never affect accumulated seconds.
 */
data class AccountingSample(
  val ownerId: String?,
  val trackId: String,
  val source: MusicTrack.Source,
  val playing: Boolean,
  val ready: Boolean,
  val elapsedMillis: Long,
  val wallMillis: Long,
  val isLoading: Boolean = false
)

data class AccountingEvent(
  val ownerId: String,
  val source: MusicTrack.Source,
  val songId: String?,
  val seconds: Int,
  val startedAtMillis: Long,
  val endedAtMillis: Long
)

interface AccountingPersistence {
  fun append(event: AccountingEvent)
  fun saveCheckpoint(sample: AccountingSample, startedAtMillis: Long, accumulatedMillis: Long)
  fun clearCheckpoint()
}

class ListeningAccountingEngine(private val persistence: AccountingPersistence) {
  private var previousElapsed = 0L
  private var hasPreviousElapsed = false
  private var previousEligible = false
  private var checkpointElapsed = 0L
  private var current: AccountingSample? = null
  private var startedAtMillis = 0L
  private var accumulatedMillis = 0L

  fun sample(sample: AccountingSample) {
    val old = current
    if (old != null && (old.ownerId != sample.ownerId || old.trackId != sample.trackId || old.source != sample.source)) {
      flush()
      previousEligible = false
      startedAtMillis = 0L
      accumulatedMillis = 0L
    }
    current = sample
    if (!hasPreviousElapsed) {
      previousElapsed = sample.elapsedMillis
      hasPreviousElapsed = true
    }
    val delta = (sample.elapsedMillis - previousElapsed).coerceIn(0L, MAX_SAMPLE_GAP_MILLIS)
    val eligible = sample.ownerId != null && sample.playing && sample.ready
    if (eligible && previousEligible) {
      if (startedAtMillis == 0L) startedAtMillis = sample.wallMillis - delta
      accumulatedMillis += delta
      emitFullSegments(sample)
      if (accumulatedMillis > 0L && sample.elapsedMillis - checkpointElapsed >= CHECKPOINT_MILLIS) {
        persistence.saveCheckpoint(sample, startedAtMillis, accumulatedMillis)
        checkpointElapsed = sample.elapsedMillis
      }
    } else if (eligible) {
      if (startedAtMillis == 0L) startedAtMillis = sample.wallMillis
      if (sample.elapsedMillis - checkpointElapsed >= CHECKPOINT_MILLIS) {
        persistence.saveCheckpoint(sample, startedAtMillis, accumulatedMillis)
        checkpointElapsed = sample.elapsedMillis
      }
    }
    previousEligible = eligible
    previousElapsed = sample.elapsedMillis
  }

  /**
   * Restores only the already sampled duration from the durable checkpoint.
   * The next sample starts a fresh observable interval; elapsed time while
   * the process was absent is deliberately never inferred.
   */
  fun restoreCheckpoint(
    sample: AccountingSample,
    startedAtMillis: Long,
    accumulatedMillis: Long
  ) {
    require(sample.ownerId != null) { "OWNER_REQUIRED" }
    require(accumulatedMillis >= 0L) { "INVALID_CHECKPOINT" }
    current = sample
    previousElapsed = sample.elapsedMillis
    hasPreviousElapsed = true
    previousEligible = false
    checkpointElapsed = sample.elapsedMillis
    this.startedAtMillis = startedAtMillis
    this.accumulatedMillis = accumulatedMillis
  }

  fun pauseOrSeek() {
    flush()
    previousEligible = false
  }

  fun switchOwner(ownerId: String?) {
    flush()
    current = current?.copy(ownerId = ownerId)
    previousEligible = false
  }

  fun taskRemoved() = flush()

  fun flush() {
    val sample = current
    if (sample == null) {
      persistence.clearCheckpoint()
      return
    }
    val seconds = floor(accumulatedMillis / 1_000.0).toInt()
    if (seconds in 1..60 && sample.ownerId != null) {
      persistence.append(
        AccountingEvent(
          ownerId = sample.ownerId,
          source = sample.source,
          songId = sample.trackId.takeIf { sample.source == MusicTrack.Source.ONLINE },
          seconds = seconds,
          startedAtMillis = startedAtMillis,
          endedAtMillis = startedAtMillis + seconds * 1_000L
        )
      )
    }
    accumulatedMillis = 0L
    startedAtMillis = 0L
    persistence.clearCheckpoint()
  }

  private fun emitFullSegments(sample: AccountingSample) {
    while (accumulatedMillis >= EVENT_MILLIS) {
      val ownerId = sample.ownerId ?: return
      persistence.append(
        AccountingEvent(
          ownerId = ownerId,
          source = sample.source,
          songId = sample.trackId.takeIf { sample.source == MusicTrack.Source.ONLINE },
          seconds = 60,
          startedAtMillis = startedAtMillis,
          endedAtMillis = startedAtMillis + EVENT_MILLIS
        )
      )
      accumulatedMillis -= EVENT_MILLIS
      startedAtMillis += EVENT_MILLIS
      persistence.clearCheckpoint()
    }
  }

  companion object {
    private const val CHECKPOINT_MILLIS = 5_000L
    private const val EVENT_MILLIS = 60_000L
    private const val MAX_SAMPLE_GAP_MILLIS = 2_500L
  }
}
