package expo.modules.ecfcmusic

import android.content.Context
import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class EcfcMusicModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private lateinit var audioPickerLauncher: expo.modules.kotlin.activityresult.AppContextActivityResultLauncher<AudioPickerOptions, List<Uri>>

  override fun definition() = ModuleDefinition {
    Name("EcfcMusic")

    AsyncFunction("setIdentity") Coroutine { ownerId: String? ->
      val normalized = ownerId?.trim()?.takeIf(String::isNotEmpty)
      MusicPlaybackService.setIdentity(context, normalized)
      true
    }

    AsyncFunction("playQueue") Coroutine { tracks: List<Map<String, Any?>>, index: Int, expectedOwnerId: String? ->
      require(tracks.isNotEmpty()) { "EMPTY_QUEUE" }
      require(index in tracks.indices) { "INVALID_QUEUE_INDEX" }
      MusicPlaybackService.submit(
        context,
        MusicPlaybackService.Operation.PlayQueue(tracks, index, expectedOwnerId)
      )
      true
    }

    AsyncFunction("updateQueue") Coroutine { tracks: List<Map<String, Any?>>, index: Int, expectedOwnerId: String? ->
      require(tracks.isNotEmpty()) { "EMPTY_QUEUE" }
      require(index in tracks.indices) { "INVALID_QUEUE_INDEX" }
      MusicPlaybackService.submit(
        context,
        MusicPlaybackService.Operation.UpdateQueue(tracks, index, expectedOwnerId)
      )
      true
    }

    AsyncFunction("command") Coroutine { command: Map<String, Any?>, expectedOwnerId: String? ->
      require(command["name"]?.toString()?.isNotBlank() == true) { "INVALID_COMMAND" }
      MusicPlaybackService.submit(
        context,
        MusicPlaybackService.Operation.Command(command, expectedOwnerId)
      )
      true
    }

    AsyncFunction("getState") Coroutine { ->
      val snapshot = MusicPlaybackService.snapshot(context).toMutableMap()
      val owner = snapshot["ownerId"] as? String
      snapshot["rejectedEventCount"] = withContext(Dispatchers.IO) {
        if (owner == null) 0 else MusicDatabase.get(context).rejectedCount(owner)
      }
      snapshot
    }

    AsyncFunction("getLibrary") Coroutine { ->
      withContext(Dispatchers.IO) {
        MusicDatabase.get(context).listLibrary().map { it.toMap() }
      }
    }

    AsyncFunction("importAudio") Coroutine { ->
      val selected = audioPickerLauncher.launch(AudioPickerOptions())
      if (selected.isEmpty()) {
        return@Coroutine mapOf(
          "imported" to 0,
          "skipped" to 0,
          "failed" to 0,
          "errors" to emptyList<Map<String, Any?>>()
        )
      }
      withContext(Dispatchers.IO) {
        MusicLibraryImporter(
          context = context,
          database = MusicDatabase.get(context),
          stateStore = MusicStateStore.get(context)
        ).importUris(selected).toMap()
      }
    }

    AsyncFunction("removeLocal") Coroutine { id: String ->
      MusicPlaybackService.removeLocal(context, id)
      withContext(Dispatchers.IO) {
        val database = MusicDatabase.get(context)
        val item = database.removeLibraryItem(id) ?: return@withContext false
        item.artwork?.let { path ->
          // Only app-private artwork is removed. The persisted SAF URI is
          // deliberately never deleted.
          val artwork = java.io.File(path).canonicalFile
          val artworkRoot = java.io.File(context.filesDir, "ecfc-music-artwork").canonicalFile
          if (artwork.parentFile == artworkRoot) artwork.delete()
        }
        if (database.listLibrary().none { it.uri == item.uri }) {
          runCatching { context.contentResolver.releasePersistableUriPermission(Uri.parse(item.uri), android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION) }
        }
        true
      }
    }

    AsyncFunction("getPendingEvents") Coroutine { ownerId: String ->
      val currentOwner = MusicStateStore.get(context).ownerId
      require(currentOwner == ownerId) { "OWNER_MISMATCH" }
      withContext(Dispatchers.IO) {
        MusicStateStore.get(context).withOwner(ownerId) {
          val database = MusicDatabase.get(context)
          if (!MusicPlaybackService.isAlive()) database.finalizeCheckpoint()
          database.listPending(ownerId).map { it.toMap() }
        }
      }
    }

    AsyncFunction("ackEvents") Coroutine { ownerId: String, ids: List<String> ->
      val currentOwner = MusicStateStore.get(context).ownerId
      require(currentOwner == ownerId) { "OWNER_MISMATCH" }
      withContext(Dispatchers.IO) {
        MusicStateStore.get(context).withOwner(ownerId) { MusicDatabase.get(context).acknowledge(ownerId, ids) }
      }
    }

    AsyncFunction("rejectEvents") Coroutine { ownerId: String, ids: List<String> ->
      val currentOwner = MusicStateStore.get(context).ownerId
      require(currentOwner == ownerId) { "OWNER_MISMATCH" }
      withContext(Dispatchers.IO) {
        MusicStateStore.get(context).withOwner(ownerId) { MusicDatabase.get(context).reject(ownerId, ids, "OVERLAPPING_INTERVAL") }
      }
    }

    RegisterActivityContracts {
      audioPickerLauncher = registerForActivityResult(AudioPickerContract())
    }
  }
}
