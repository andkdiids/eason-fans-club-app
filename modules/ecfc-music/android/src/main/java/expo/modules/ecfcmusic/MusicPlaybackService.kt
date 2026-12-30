package expo.modules.ecfcmusic

import android.app.PendingIntent
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.source.MediaSource
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.Futures
import android.os.Bundle
import java.util.Locale
import okhttp3.OkHttpClient

@OptIn(UnstableApi::class)
class MusicPlaybackService : MediaSessionService() {
  private lateinit var player: ExoPlayer
  private lateinit var mediaSession: MediaSession
  private lateinit var database: MusicDatabase
  private lateinit var stateStore: MusicStateStore
  private lateinit var tracker: PlaybackTracker
  private var queue: List<MusicTrack> = emptyList()
  private var lastError: String? = null
  @Volatile private var cleaned = false
  private val mainHandler = Handler(Looper.getMainLooper())

  private val noisyReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      if (!cleaned && intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
        if (::tracker.isInitialized) tracker.onPauseOrSeek()
        player.pause()
      }
    }
  }

  private val playerListener = object : Player.Listener {
    override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
      val index = player.currentMediaItemIndex
      val current = queue.getOrNull(index)
      tracker.onTrackChanged(current)
      current?.let { if (it.source == MusicTrack.Source.LOCAL) database.markPlayed(it.id) }
      lastError = null
    }

    override fun onPositionDiscontinuity(
      oldPosition: Player.PositionInfo,
      newPosition: Player.PositionInfo,
      reason: Int
    ) {
      if (reason == Player.DISCONTINUITY_REASON_SEEK) tracker.onPauseOrSeek()
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
      if (playbackState == Player.STATE_ENDED) handleEnded()
    }

    override fun onIsPlayingChanged(isPlaying: Boolean) {
      if (::tracker.isInitialized) { if (isPlaying) tracker.start() else tracker.onPauseOrSeek() }
    }

    override fun onPlayerError(error: PlaybackException) {
      tracker.onPauseOrSeek()
      player.pause()
      lastError = playbackError(error)
    }
  }

  override fun onCreate() {
    super.onCreate()
    instance = this
    stateStore = MusicStateStore.get(applicationContext)
    // Every explicit startForegroundService must be acknowledged before
    // player preparation, even if the initial queue was already cancelled.
    val needsForeground = synchronized(lock) {
      val requested = startRequested
      startRequested = false
      requested
    }
    if (needsForeground) {
      try { promoteStartingService() } catch (error: RuntimeException) {
        stateStore.playbackError = "PLAYBACK_SERVICE_START_FAILED"
        synchronized(lock) { pendingOperations.clear() }
        stopAndRelease("foreground-start-failed")
        return
      }
    }
    database = MusicDatabase.get(applicationContext)
    setMediaNotificationProvider(
      DefaultMediaNotificationProvider.Builder(this)
        .setChannelId(NOTIFICATION_CHANNEL_ID)
        .setNotificationId(NOTIFICATION_ID)
        .build()
    )
    player = ExoPlayer.Builder(this)
      .setMediaSourceFactory(DefaultMediaSourceFactory(dataSourceFactory()))
      .build()
      .apply {
        setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(androidx.media3.common.C.USAGE_MEDIA)
            .setContentType(androidx.media3.common.C.AUDIO_CONTENT_TYPE_MUSIC)
            .build(),
          true
        )
        setWakeMode(C.WAKE_MODE_LOCAL)
        setHandleAudioBecomingNoisy(false)
        addListener(playerListener)
      }
    tracker = PlaybackTracker(
      database = database,
      ownerProvider = { stateStore.ownerId },
      playerProvider = { player },
      trackProvider = { queue.getOrNull(player.currentMediaItemIndex) },
      errorSink = { error ->
        lastError = error
        if (error != null && ::player.isInitialized) player.pause()
      }
    )
    tracker.start()
    registerReceiver(noisyReceiver, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY))
    val sessionBuilder = MediaSession.Builder(this, player).setCallback(MusicSessionCallback())
    packageManager.getLaunchIntentForPackage(packageName)?.let { launch ->
      sessionBuilder.setSessionActivity(PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    }
    mediaSession = sessionBuilder.build()
    synchronized(lock) {
      val operations = pendingOperations.toList()
      pendingOperations.clear()
      operations.forEach { operation -> apply(operation) }
      if (queue.isEmpty()) stopAndRelease("empty-or-cancelled-start")
    }
  }

  private fun promoteStartingService() {
    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(NOTIFICATION_CHANNEL_ID, "EasMUSIC", NotificationManager.IMPORTANCE_LOW))
    }
    val notification = NotificationCompat.Builder(this, NOTIFICATION_CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_media_play)
      .setContentTitle("EasMUSIC")
      .setContentText("\u6b63\u5728\u51c6\u5907\u64ad\u653e")
      .setOnlyAlertOnce(true).setOngoing(true).build()
    ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Commands are delivered through the process-local queue. This service is
    // intentionally not sticky and never restores audio by itself.
    if (!cleaned) super.onStartCommand(intent, flags, startId)
    return START_NOT_STICKY
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? {
    if (cleaned || !isAllowedController(controllerInfo)) return null
    return if (::mediaSession.isInitialized) mediaSession else null
  }

  override fun onUpdateNotification(session: MediaSession, startInForegroundRequired: Boolean) {
    if (!cleaned) super.onUpdateNotification(session, startInForegroundRequired)
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    stopAndRelease("task-removed")
    // Explicit product policy: no media resumption after removing the task.
  }

  override fun onDestroy() {
    stopAndRelease("destroy")
    super.onDestroy()
    // A play submitted during teardown must wait for this service instance
    // to finish; otherwise Android may deliver the new foreground start to
    // an already-cleaned session.
    if (instance === this) instance = null
    if (instance == null) {
      mainHandler.post { runCatching { requestPendingStart(applicationContext) } }
    }
  }

  private fun apply(operation: Operation) {
    if (cleaned || operation.expectedOwnerId != stateStore.ownerId) return
    try {
      when (operation) {
        is Operation.PlayQueue -> playQueue(operation.tracks, operation.index)
        is Operation.UpdateQueue -> updateQueue(operation.tracks, operation.index)
        is Operation.Command -> applyCommand(operation.command)
      }
    } catch (error: Exception) {
      if (!cleaned && ::tracker.isInitialized) tracker.onPauseOrSeek()
      if (!cleaned && ::player.isInitialized) runCatching { player.pause() }
      lastError = error.message?.takeIf(String::isNotBlank) ?: "PLAYBACK_REQUEST_FAILED"
      stateStore.playbackError = lastError
    }
  }

  private fun playQueue(rawTracks: List<Map<String, Any?>>, index: Int) {
    val tracks = parseTracks(rawTracks)
    check(!tracker.hasStorageError()) { "STATS_STORAGE_ERROR" }
    require(tracks.isNotEmpty()) { "EMPTY_QUEUE" }
    require(index in tracks.indices) { "INVALID_QUEUE_INDEX" }
    tracker.onPauseOrSeek()
    queue = tracks
    lastError = null
    stateStore.playbackError = null
    val mediaSources = tracks.map(::mediaSource)
    player.setMediaSources(mediaSources, index, C.TIME_UNSET)
    player.prepare()
    player.play()
    tracker.onTrackChanged(tracks[index])
    database.markPlayedIfLocal(tracks[index])
  }

  private fun updateQueue(rawTracks: List<Map<String, Any?>>, requestedIndex: Int) {
    val tracks = parseTracks(rawTracks)
    require(tracks.isNotEmpty()) { "EMPTY_QUEUE" }
    require(requestedIndex in tracks.indices) { "INVALID_QUEUE_INDEX" }
    val currentId = queue.getOrNull(player.currentMediaItemIndex)?.key
    val currentPosition = player.currentPosition.coerceAtLeast(0L)
    // Preserve the user's play intent while the current item is buffering;
    // isPlaying is false during BUFFERING and would otherwise pause the new
    // queue permanently.
    val playIntent = player.playWhenReady || player.isPlaying
    val currentNewIndex = currentId?.let { id -> tracks.indexOfFirst { it.key == id } } ?: -1
    val targetIndex = if (currentNewIndex >= 0) currentNewIndex else requestedIndex
    tracker.onPauseOrSeek()
    queue = tracks
    lastError = null
    player.setMediaSources(tracks.map(::mediaSource), targetIndex, if (currentNewIndex >= 0) currentPosition else C.TIME_UNSET)
    player.prepare()
    if (playIntent) player.play() else player.pause()
    tracker.onTrackChanged(tracks[targetIndex])
  }

  private fun applyCommand(command: Map<String, Any?>) {
    val name = command["name"]?.toString()?.trim()?.lowercase(Locale.US) ?: return
    when (name) {
      "play", "resume", "toggle" -> {
        check(!tracker.hasStorageError()) { "STATS_STORAGE_ERROR" }
        if (name == "toggle" && player.isPlaying) {
          tracker.onPauseOrSeek()
          player.pause()
        } else if (name == "resume" && lastError != null) {
          // Explicit user retry only: clear the surfaced error and prepare
          // once more. There is no automatic retry loop or fake playing state.
          lastError = null
          player.prepare()
          player.play()
        } else if (lastError == null) {
          player.play()
        }
      }

      "pause" -> {
        tracker.onPauseOrSeek()
        player.pause()
      }

      "stop" -> stopAndRelease("command-stop")

      "seek" -> {
        val seconds = command["value"].asDoubleOrNull() ?: return
        tracker.onPauseOrSeek()
        player.seekTo((seconds.coerceAtLeast(0.0) * 1_000.0).toLong())
      }

      "next" -> {
        tracker.onPauseOrSeek()
        player.seekToNextMediaItem()
      }

      "previous", "prev" -> {
        tracker.onPauseOrSeek()
        player.seekToPreviousMediaItem()
      }

      "repeat" -> player.repeatMode = when (command["value"]?.toString()?.uppercase(Locale.US)) {
        "ONE", "1" -> Player.REPEAT_MODE_ONE
        "ALL", "2" -> Player.REPEAT_MODE_ALL
        else -> Player.REPEAT_MODE_OFF
      }

      "shuffle" -> player.shuffleModeEnabled = command["value"].asBooleanOrNull() ?: false

      "queue" -> {
        val rawTracks = command["tracks"] as? List<*> ?: return
        @Suppress("UNCHECKED_CAST")
        updateQueue(rawTracks.filterIsInstance<Map<String, Any?>>(), command["index"].asIntOrNull() ?: 0)
      }
    }
  }

  private fun handleEnded() {
    if (player.repeatMode == Player.REPEAT_MODE_ONE) return
    if (player.hasNextMediaItem()) {
      player.seekToNextMediaItem()
      player.play()
    } else if (player.repeatMode == Player.REPEAT_MODE_ALL && player.mediaItemCount > 0) {
      player.seekTo(0, 0L)
      player.play()
    } else {
      tracker.onPauseOrSeek()
      player.pause()
    }
  }

  private fun stopAndRelease(reason: String) {
    if (cleaned) return
    cleaned = true
    // No new controller/poll may acquire a session undergoing teardown.
    // Finalize accounting while the player and its ownership are still valid.
    if (::tracker.isInitialized) runCatching { tracker.stop() }.onFailure {
      stateStore.playbackError = "STATS_STORAGE_ERROR"
    }
    // Detach Media3 session/notification listeners before releasing their player.
    if (::player.isInitialized) runCatching { player.removeListener(playerListener) }
    if (::mediaSession.isInitialized) {
      runCatching { removeSession(mediaSession) }
      runCatching { mediaSession.release() }
    }
    if (::player.isInitialized) {
      runCatching { player.stop() }
      runCatching { player.release() }
    }
    queue = emptyList()
    runCatching { unregisterReceiver(noisyReceiver) }
    runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
    runCatching { getSystemService(android.app.NotificationManager::class.java)?.cancel(NOTIFICATION_ID) }
    stopSelf()
  }

  private fun dataSourceFactory(): DefaultDataSource.Factory {
    return DefaultDataSource.Factory(
      this,
      DefaultHttpDataSource.Factory()
    )
  }

  private fun mediaSource(track: MusicTrack): MediaSource {
    val httpFactory = if (track.headers.isNotEmpty()) {
      // Authenticated first-party playback must never follow a 3xx response:
      // OkHttp returns the redirect to Media3, so no bearer or beta token can
      // be copied to another origin.
      OkHttpDataSource.Factory(
        OkHttpClient.Builder()
          .followRedirects(false)
          .followSslRedirects(false)
          .build()
      ).setDefaultRequestProperties(track.headers)
    } else {
      DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(false)
    }
    val factory = DefaultMediaSourceFactory(DefaultDataSource.Factory(this, httpFactory))
    return factory.createMediaSource(track.toMediaItem())
  }

  private fun parseTracks(raw: List<Map<String, Any?>>): List<MusicTrack> = raw.map { value ->
    val parsed = MusicTrack.parse(value)
    if (parsed.source != MusicTrack.Source.LOCAL) return@map parsed
    val stored = database.getLibraryItem(parsed.id) ?: throw IllegalArgumentException("LOCAL_TRACK_NOT_IN_LIBRARY")
    require(stored.uri == parsed.uri) { "LOCAL_TRACK_URI_MISMATCH" }
    parsed.copy(
      uri = stored.uri,
      title = stored.title,
      artist = stored.artist,
      album = stored.album,
      artwork = stored.artwork,
      headers = emptyMap()
    )
  }

  private fun isAllowedController(controller: MediaSession.ControllerInfo): Boolean {
    // Framework trust covers system/OEM media controls and avoids rejecting
    // legacy controllers whose package name is unavailable on API 24.
    return controller.isTrusted
  }

  private fun playbackError(error: PlaybackException): String {
    val cause = error.cause
    val responseCode = cause?.javaClass?.name?.let { className ->
      if (className.contains("InvalidResponseCodeException")) {
        runCatching { cause.javaClass.getField("responseCode").getInt(cause) }.getOrNull()
      } else null
    }
    if (responseCode == 401) return "HTTP_401"
    return when (error.errorCode) {
      PlaybackException.ERROR_CODE_DECODER_INIT_FAILED,
      PlaybackException.ERROR_CODE_DECODING_FAILED,
      PlaybackException.ERROR_CODE_AUDIO_TRACK_INIT_FAILED -> "AUDIO_DECODE_ERROR"
      else -> "PLAYBACK_ERROR_${error.errorCode}"
    }
  }

  private fun Any?.asDoubleOrNull(): Double? = when (this) {
    is Number -> toDouble()
    else -> this?.toString()?.toDoubleOrNull()
  }

  private fun Any?.asIntOrNull(): Int? = asDoubleOrNull()?.toInt()

  private fun Any?.asBooleanOrNull(): Boolean? = when (this) {
    is Boolean -> this
    is Number -> toDouble() != 0.0
    else -> this?.toString()?.lowercase(Locale.US)?.let { value ->
      when (value) {
        "true", "1", "on" -> true
        "false", "0", "off" -> false
        else -> null
      }
    }
  }

  private inner class MusicSessionCallback : MediaSession.Callback {
    override fun onConnect(
      session: MediaSession,
      controller: MediaSession.ControllerInfo
    ): MediaSession.ConnectionResult {
      if (!isAllowedController(controller)) return MediaSession.ConnectionResult.reject()
      return MediaSession.ConnectionResult.AcceptedResultBuilder(session)
        .setAvailablePlayerCommands(MediaSession.ConnectionResult.DEFAULT_PLAYER_COMMANDS)
        .build()
    }

    override fun onCustomCommand(
      session: MediaSession,
      controller: MediaSession.ControllerInfo,
      command: SessionCommand,
      args: Bundle
    ): ListenableFuture<SessionResult> {
      if (!isAllowedController(controller)) return Futures.immediateFuture(
        SessionResult(SessionResult.RESULT_ERROR_PERMISSION_DENIED)
      )
      return super.onCustomCommand(session, controller, command, args)
    }
  }

  sealed class Operation(open val expectedOwnerId: String?) {
    data class PlayQueue(val tracks: List<Map<String, Any?>>, val index: Int, override val expectedOwnerId: String?) : Operation(expectedOwnerId)
    data class UpdateQueue(val tracks: List<Map<String, Any?>>, val index: Int, override val expectedOwnerId: String?) : Operation(expectedOwnerId)
    data class Command(val command: Map<String, Any?>, override val expectedOwnerId: String?) : Operation(expectedOwnerId)
  }

  companion object {
    private const val NOTIFICATION_ID = 0xECFC
    private const val NOTIFICATION_CHANNEL_ID = "ecfc_music_playback"
    private val lock = Any()
    @Volatile private var instance: MusicPlaybackService? = null
    private val pendingOperations = ArrayDeque<Operation>()
    private var startRequested = false

    /** Called only on the main dispatcher, once for a queued cold start. */
    private fun requestPendingStart(context: Context) {
      val shouldStart = synchronized(lock) {
        if (instance != null || startRequested || pendingOperations.isEmpty()) false
        else { startRequested = true; true }
      }
      if (!shouldStart) return
      try { ContextCompat.startForegroundService(context.applicationContext, Intent(context.applicationContext, MusicPlaybackService::class.java)) }
      catch (error: RuntimeException) {
        synchronized(lock) { startRequested = false; pendingOperations.clear() }
        MusicStateStore.get(context).playbackError = "PLAYBACK_SERVICE_START_FAILED"
        throw error
      }
    }

    suspend fun submit(context: Context, operation: Operation) {
      kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main.immediate) {
        val store = MusicStateStore.get(context)
        require(store.ownerId == operation.expectedOwnerId) { "MUSIC_OWNER_CHANGED" }
        val service = instance
        if (service != null && !service.cleaned) { service.apply(operation); return@withContext }
        if (operation !is Operation.PlayQueue) {
          if (operation is Operation.Command && operation.command["name"] in listOf("stop", "pause")) {
            synchronized(lock) { pendingOperations.clear() }
          }
          return@withContext
        }
        synchronized(lock) {
          // The latest user-selected queue supersedes any still-pending start.
          pendingOperations.clear()
          pendingOperations.addLast(operation)
        }
        requestPendingStart(context)
      }
    }

    suspend fun setIdentity(context: Context, ownerId: String?) {
      val normalized = ownerId?.trim()?.takeIf(String::isNotEmpty)
      kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main.immediate) {
        val service = instance
        if (service != null && !service.cleaned) service.changeIdentity(normalized)
        else {
          synchronized(lock) { pendingOperations.removeAll { it.expectedOwnerId != normalized } }
          MusicStateStore.get(context).setOwner(normalized)
        }
      }
    }

    suspend fun snapshot(context: Context): Map<String, Any?> =
      kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main.immediate) {
        instance?.takeUnless { it.cleaned }?.snapshotInternal() ?: MusicStateStore.get(context).baselineState()
      }

    suspend fun removeLocal(context: Context, id: String) {
      kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main.immediate) {
        instance?.takeUnless { it.cleaned }?.removeLocalFromQueue(id)
      }
    }

    fun isAlive(): Boolean = instance?.cleaned == false

  }

  private fun changeIdentity(ownerId: String?) {
    if (stateStore.ownerId == ownerId) return
    stopAndRelease("identity-change")
    MusicStateStore.get(applicationContext).setOwner(ownerId)
  }

  private fun removeLocalFromQueue(id: String) {
    val indexes = queue.mapIndexedNotNull { index, track -> index.takeIf { track.source == MusicTrack.Source.LOCAL && track.id == id } }
    if (indexes.isEmpty()) return
    val currentIndex = player.currentMediaItemIndex
    if (currentIndex in indexes) {
      stopAndRelease("local-removed")
      return
    }
    tracker.onPauseOrSeek()
    val updated = queue.filterIndexed { index, _ -> index !in indexes }
    indexes.asReversed().forEach { index ->
      if (index < player.mediaItemCount) player.removeMediaItem(index)
    }
    queue = updated
  }

  private fun snapshotInternal(): Map<String, Any?> {
    val current = queue.getOrNull(player.currentMediaItemIndex)
    val duration = player.duration.takeIf { it != C.TIME_UNSET && it >= 0L } ?: 0L
    val index = if (player.currentMediaItemIndex >= 0) player.currentMediaItemIndex else -1
    val sourceName: String? = current?.source?.name
    return linkedMapOf<String, Any?>(
      "ownerId" to stateStore.ownerId,
      "trackId" to current?.id,
      "source" to sourceName,
      "index" to index,
      "playing" to (player.isPlaying && lastError == null),
      "buffering" to (player.playbackState == Player.STATE_BUFFERING),
      "position" to player.currentPosition.coerceAtLeast(0L) / 1_000.0,
      "duration" to duration / 1_000.0,
      "error" to lastError,
      "repeatMode" to when (player.repeatMode) {
        Player.REPEAT_MODE_ONE -> "ONE"
        Player.REPEAT_MODE_ALL -> "ALL"
        else -> "OFF"
      },
      "shuffle" to player.shuffleModeEnabled,
      "queue" to queue.map { it.toSafeMap() },
      "rejectedEventCount" to stateStore.ownerId?.let(database::rejectedCount),
      "importProgress" to stateStore.importProgress()
    )
  }
}

private fun MusicDatabase.markPlayedIfLocal(track: MusicTrack) {
  if (track.source == MusicTrack.Source.LOCAL) markPlayed(track.id)
}
