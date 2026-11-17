package expo.modules.ecfcmusic

import android.content.Context
import android.content.SharedPreferences

/** Small, non-secret persistence for the last explicitly bound owner. */
class MusicStateStore private constructor(private val preferences: SharedPreferences) {
  var ownerId: String?
    get() = preferences.getString(KEY_OWNER_ID, null)
    private set(value) {
      preferences.edit().apply {
        if (value == null) remove(KEY_OWNER_ID) else putString(KEY_OWNER_ID, value)
      }.apply()
    }

  @Volatile var playbackError: String? = null

  @Volatile
  private var progress: Map<String, Any?> = emptyProgress()

  private val identityLock = Any()
  fun setOwner(value: String?) = synchronized(identityLock) { ownerId = value }
  fun <T> withOwner(expectedOwnerId: String, operation: () -> T): T = synchronized(identityLock) {
    require(ownerId == expectedOwnerId) { "OWNER_MISMATCH" }
    operation()
  }

  fun setImportProgress(value: Map<String, Any?>) {
    progress = LinkedHashMap(value)
  }

  fun importProgress(): Map<String, Any?> = LinkedHashMap(progress)

  fun baselineState(): Map<String, Any?> = linkedMapOf(
    "ownerId" to ownerId,
    "trackId" to null,
    "source" to null,
    "index" to -1,
    "playing" to false,
    "buffering" to false,
    "position" to 0.0,
    "duration" to 0.0,
    "error" to playbackError,
    "repeatMode" to "OFF",
    "shuffle" to false,
    "queue" to emptyList<Map<String, Any?>>(),
    "rejectedEventCount" to 0,
    "importProgress" to importProgress()
  )

  companion object {
    private const val PREFS = "ecfc_music_state"
    private const val KEY_OWNER_ID = "owner_id"

    @Volatile
    private var instance: MusicStateStore? = null

    fun get(context: Context): MusicStateStore {
      return instance ?: synchronized(this) {
        instance ?: MusicStateStore(
          context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        ).also { instance = it }
      }
    }

    fun emptyProgress(): Map<String, Any?> = linkedMapOf(
      "active" to false,
      "completed" to 0,
      "total" to 0,
      "current" to null,
      "error" to null
    )
  }
}
