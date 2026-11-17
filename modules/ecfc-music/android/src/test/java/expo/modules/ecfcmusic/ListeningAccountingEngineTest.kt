package expo.modules.ecfcmusic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ListeningAccountingEngineTest {
  private class FakePersistence : AccountingPersistence {
    val events = mutableListOf<AccountingEvent>()
    var checkpoints = 0
    var clears = 0

    override fun append(event: AccountingEvent) { events += event }
    override fun saveCheckpoint(sample: AccountingSample, startedAtMillis: Long, accumulatedMillis: Long) {
      checkpoints++
    }
    override fun clearCheckpoint() { clears++ }
  }

  @Test
  fun readyLoadingStillCountsAndLocalEventHasNoSongId() {
    val persistence = FakePersistence()
    val engine = ListeningAccountingEngine(persistence)
    engine.sample(sample(0, playing = true, ready = true, isLoading = true))
    engine.sample(sample(2_000, playing = true, ready = true, isLoading = true))
    engine.pauseOrSeek()

    assertEquals(1, persistence.events.size)
    assertEquals(2, persistence.events.single().seconds)
    assertNull(persistence.events.single().songId)
  }

  @Test
  fun pauseSeekAndFlushAreIdempotentAndNeverUsePosition() {
    val persistence = FakePersistence()
    val engine = ListeningAccountingEngine(persistence)
    engine.sample(sample(0, playing = true, ready = true))
    engine.sample(sample(2_000, playing = true, ready = true))
    engine.pauseOrSeek()
    engine.pauseOrSeek()

    assertEquals(1, persistence.events.size)
    assertEquals(2, persistence.events.single().seconds)
  }

  @Test
  fun checkpointAndTaskRemovalPersistOnlySampledSeconds() {
    val persistence = FakePersistence()
    val engine = ListeningAccountingEngine(persistence)
    engine.sample(sample(0, playing = true, ready = true))
    engine.sample(sample(5_000, playing = true, ready = true))
    assertEquals(1, persistence.checkpoints)
    engine.taskRemoved()
    engine.taskRemoved()

    assertEquals(1, persistence.events.size)
    assertEquals(2, persistence.events.single().seconds)
  }

  @Test
  fun accountSwitchFlushesOldOwnerBeforeNewOwner() {
    val persistence = FakePersistence()
    val engine = ListeningAccountingEngine(persistence)
    engine.sample(sample(0, owner = "old", playing = true, ready = true))
    engine.sample(sample(2_000, owner = "old", playing = true, ready = true))
    engine.switchOwner("new")
    engine.sample(sample(4_000, owner = "new", playing = true, ready = true))
    engine.sample(sample(7_000, owner = "new", playing = true, ready = true))
    engine.flush()

    assertEquals(listOf("old", "new"), persistence.events.map { it.ownerId })
    assertEquals(listOf(2, 2), persistence.events.map { it.seconds })
  }

  @Test
  fun sixtySecondSegmentsAndRemainderCountActualReadyPlayingTime() {
    val persistence = FakePersistence()
    val engine = ListeningAccountingEngine(persistence)
    for (second in 0L..65L) engine.sample(sample(second * 1_000, playing = true, ready = true, isLoading = true))
    engine.flush()
    assertEquals(listOf(60, 5), persistence.events.map { it.seconds })
    assertEquals(65, persistence.events.sumOf { it.seconds })
  }

  @Test
  fun bufferingAndPausedSamplesDoNotCount() {
    val persistence = FakePersistence()
    val engine = ListeningAccountingEngine(persistence)
    engine.sample(sample(0, playing = false, ready = false))
    engine.sample(sample(1_000, playing = true, ready = false))
    engine.sample(sample(2_000, playing = false, ready = true))
    engine.sample(sample(3_000, playing = true, ready = true))
    engine.sample(sample(4_000, playing = true, ready = true))
    engine.sample(sample(5_000, playing = false, ready = true))
    engine.flush()
    assertEquals(1, persistence.events.sumOf { it.seconds })
  }

  @Test
  fun processGapWithNoObservablePlayingSampleDoesNotInventTime() {
    val persistence = FakePersistence()
    val engine = ListeningAccountingEngine(persistence)
    engine.sample(sample(0, playing = true, ready = true))
    engine.sample(sample(31_000, playing = false, ready = true))
    engine.pauseOrSeek()
    assertEquals(0, persistence.events.size)
    engine.sample(sample(32_000, playing = true, ready = true))
    engine.sample(sample(33_000, playing = true, ready = true))
    engine.flush()
    assertEquals(1, persistence.events.sumOf { it.seconds })
  }

  @Test
  fun failedPersistenceNeverClearsTheOnlyDurableCheckpoint() {
    var cleared = false
    val engine = ListeningAccountingEngine(object : AccountingPersistence {
      override fun append(event: AccountingEvent) { throw IllegalStateException("disk full") }
      override fun saveCheckpoint(sample: AccountingSample, startedAtMillis: Long, accumulatedMillis: Long) {}
      override fun clearCheckpoint() { cleared = true }
    })
    engine.sample(sample(0, playing = true, ready = true))
    engine.sample(sample(2_000, playing = true, ready = true))
    org.junit.Assert.assertThrows(IllegalStateException::class.java) { engine.flush() }
    assertEquals(false, cleared)
  }

  private fun sample(
    elapsed: Long,
    owner: String? = "owner",
    playing: Boolean,
    ready: Boolean,
    isLoading: Boolean = false
  ) = AccountingSample(
    ownerId = owner,
    trackId = "local-track",
    source = MusicTrack.Source.LOCAL,
    playing = playing,
    ready = ready,
    elapsedMillis = elapsed,
    wallMillis = 1_000_000L + elapsed,
    isLoading = isLoading
  )
}
