package expo.modules.ecfcmusic

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.net.Uri
import java.io.File
import java.time.Instant
import java.util.UUID

data class LibraryItem(
  val id: String,
  val uri: String,
  val title: String,
  val artist: String,
  val album: String?,
  val durationSeconds: Long,
  val artwork: String?,
  val trackNumber: Int,
  val importedAt: Long,
  val lastPlayedAt: Long?,
  val byteSize: Long
) {
  fun toMap(): Map<String, Any?> = linkedMapOf(
    "id" to id,
    "source" to MusicTrack.Source.LOCAL.name,
    "uri" to uri,
    "title" to title,
    "artist" to artist,
    "album" to album,
    "duration" to durationSeconds,
    "artwork" to artwork?.let { value -> if (value.startsWith("/")) Uri.fromFile(File(value)).toString() else value },
    "trackNumber" to trackNumber,
    "importedAt" to importedAt,
    "lastPlayedAt" to lastPlayedAt
  )
}

data class PendingListeningEvent(
  val eventId: String,
  val source: MusicTrack.Source,
  val songId: String?,
  val seconds: Int,
  val startedAt: String,
  val endedAt: String
) {
  fun toMap(): Map<String, Any?> = linkedMapOf<String, Any?>(
    "eventId" to eventId,
    "source" to source.name,
    "seconds" to seconds,
    "startedAt" to startedAt,
    "endedAt" to endedAt
  ).also {
    // LOCAL events intentionally have no identifier that can reveal a local
    // filename, path, hash, artwork, or library/song id.
    if (source == MusicTrack.Source.ONLINE && songId != null) it["songId"] = songId
  }
}

data class PlaybackCheckpoint(
  val ownerId: String,
  val source: MusicTrack.Source,
  val trackId: String,
  val songId: String?,
  val startedAtMillis: Long,
  val accumulatedMillis: Long
)

class MusicDatabase(context: Context) : SQLiteOpenHelper(
  context.applicationContext,
  DATABASE_NAME,
  null,
  DATABASE_VERSION
) {
  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
      """
      CREATE TABLE library (
        id TEXT PRIMARY KEY NOT NULL,
        uri TEXT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT,
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        artwork TEXT,
        track_number INTEGER NOT NULL DEFAULT 0,
        imported_at INTEGER NOT NULL,
        last_played_at INTEGER,
        byte_size INTEGER NOT NULL DEFAULT -1
      )
      """.trimIndent()
    )
    db.execSQL("CREATE UNIQUE INDEX library_uri_size ON library(uri, byte_size)")
    db.execSQL(
      """
      CREATE TABLE pending_events (
        event_id TEXT PRIMARY KEY NOT NULL,
        owner_id TEXT NOT NULL,
        source TEXT NOT NULL,
        song_id TEXT,
        seconds INTEGER NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT NOT NULL
      )
      """.trimIndent()
    )
    db.execSQL("CREATE INDEX pending_events_owner ON pending_events(owner_id, event_id)")
    db.execSQL(
      """
      CREATE TABLE rejected_events (
        event_id TEXT PRIMARY KEY NOT NULL,
        owner_id TEXT NOT NULL,
        source TEXT NOT NULL,
        song_id TEXT,
        seconds INTEGER NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT NOT NULL,
        reason TEXT NOT NULL
      )
      """.trimIndent()
    )
    db.execSQL("CREATE INDEX rejected_events_owner ON rejected_events(owner_id, event_id)")
    db.execSQL(
      """
      CREATE TABLE playback_checkpoint (
        checkpoint_id INTEGER PRIMARY KEY CHECK (checkpoint_id = 1),
        owner_id TEXT NOT NULL,
        source TEXT NOT NULL,
        track_id TEXT NOT NULL,
        song_id TEXT,
        started_at_millis INTEGER NOT NULL,
        accumulated_millis INTEGER NOT NULL
      )
      """.trimIndent()
    )
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    if (oldVersion < 2) {
      db.execSQL(
        """
        CREATE TABLE IF NOT EXISTS rejected_events (
          event_id TEXT PRIMARY KEY NOT NULL,
          owner_id TEXT NOT NULL,
          source TEXT NOT NULL,
          song_id TEXT,
          seconds INTEGER NOT NULL,
          started_at TEXT NOT NULL,
          ended_at TEXT NOT NULL,
          reason TEXT NOT NULL
        )
        """.trimIndent()
      )
      db.execSQL("CREATE INDEX IF NOT EXISTS rejected_events_owner ON rejected_events(owner_id, event_id)")
    }
  }

  fun importLibraryItem(
    uri: String,
    byteSize: Long,
    title: String,
    artist: String,
    album: String?,
    durationSeconds: Long,
    artwork: String?,
    trackNumber: Int,
    importedAt: Long = System.currentTimeMillis()
  ): LibraryItem {
    val existing = findByUriAndSize(uri, byteSize)
    if (existing != null) return existing

    val item = LibraryItem(
      id = UUID.randomUUID().toString(),
      uri = uri,
      title = title,
      artist = artist,
      album = album,
      durationSeconds = durationSeconds.coerceAtLeast(0),
      artwork = artwork,
      trackNumber = trackNumber.coerceAtLeast(0),
      importedAt = importedAt,
      lastPlayedAt = null,
      byteSize = byteSize
    )
    val values = ContentValues().apply {
      put("id", item.id)
      put("uri", item.uri)
      put("title", item.title)
      put("artist", item.artist)
      put("album", item.album)
      put("duration_seconds", item.durationSeconds)
      put("artwork", item.artwork)
      put("track_number", item.trackNumber)
      put("imported_at", item.importedAt)
      putNull("last_played_at")
      put("byte_size", item.byteSize)
    }
    try {
      writableDatabase.insertOrThrow("library", null, values)
    } catch (error: Exception) {
      // A race between two imports can hit the unique uri/size index. Return
      // the already durable row instead of creating a second library item.
      findByUriAndSize(uri, byteSize)?.let { return it }
      throw error
    }
    return item
  }

  fun listLibrary(): List<LibraryItem> {
    val result = mutableListOf<LibraryItem>()
    readableDatabase.query(
      "library",
      null,
      null,
      null,
      null,
      null,
      "imported_at DESC"
    ).use { cursor ->
      while (cursor.moveToNext()) result += cursor.toLibraryItem()
    }
    return result
  }

  fun getLibraryItem(id: String): LibraryItem? {
    return readableDatabase.query("library", null, "id = ?", arrayOf(id), null, null, null).use {
      if (it.moveToFirst()) it.toLibraryItem() else null
    }
  }

  fun getLibraryItemByUriAndSize(uri: String, byteSize: Long): LibraryItem? =
    findByUriAndSize(uri, byteSize)

  fun removeLibraryItem(id: String): LibraryItem? {
    val item = getLibraryItem(id) ?: return null
    writableDatabase.delete("library", "id = ?", arrayOf(id))
    return item
  }

  fun markPlayed(id: String) {
    val values = ContentValues().apply { put("last_played_at", System.currentTimeMillis()) }
    writableDatabase.update("library", values, "id = ?", arrayOf(id))
  }

  /** Inserts one durable event and removes the checkpoint in one transaction. */
  fun appendListeningEventAndClearCheckpoint(
    ownerId: String,
    source: MusicTrack.Source,
    songId: String?,
    seconds: Int,
    startedAtMillis: Long,
    endedAtMillis: Long
  ): String? {
    val safeSeconds = seconds.takeIf { it in 1..60 } ?: return null
    val db = writableDatabase
    db.beginTransaction()
    return try {
      val eventId = UUID.randomUUID().toString()
      val values = ContentValues().apply {
        put("event_id", eventId)
        put("owner_id", ownerId)
        put("source", source.name)
        if (source == MusicTrack.Source.ONLINE && songId != null) put("song_id", songId) else putNull("song_id")
        put("seconds", safeSeconds)
        put("started_at", Instant.ofEpochMilli(startedAtMillis).toString())
        put("ended_at", Instant.ofEpochMilli(endedAtMillis).toString())
      }
      db.insertOrThrow("pending_events", null, values)
      db.delete("playback_checkpoint", "checkpoint_id = 1 AND owner_id = ?", arrayOf(ownerId))
      db.setTransactionSuccessful()
      eventId
    } finally {
      db.endTransaction()
    }
  }

  /** Finalizes an interrupted checkpoint when no playback service is alive. */
  fun finalizeCheckpoint(): Boolean {
    val db = writableDatabase
    db.beginTransaction()
    return try {
      val checkpoint = getCheckpoint()
      if (checkpoint == null) {
        db.setTransactionSuccessful()
        return false
      }
      val seconds = (checkpoint.accumulatedMillis / 1_000L).toInt()
      if (seconds in 1..60) {
        val values = ContentValues().apply {
          put("event_id", UUID.randomUUID().toString())
          put("owner_id", checkpoint.ownerId)
          put("source", checkpoint.source.name)
          if (checkpoint.source == MusicTrack.Source.ONLINE && checkpoint.songId != null) put("song_id", checkpoint.songId) else putNull("song_id")
          put("seconds", seconds)
          put("started_at", Instant.ofEpochMilli(checkpoint.startedAtMillis).toString())
          put("ended_at", Instant.ofEpochMilli(checkpoint.startedAtMillis + seconds * 1_000L).toString())
        }
        db.insertOrThrow("pending_events", null, values)
      }
      db.delete("playback_checkpoint", "checkpoint_id = 1", null)
      db.setTransactionSuccessful()
      true
    } finally {
      db.endTransaction()
    }
  }

  fun listPending(ownerId: String): List<PendingListeningEvent> {
    val result = mutableListOf<PendingListeningEvent>()
    readableDatabase.query(
      "pending_events",
      null,
      "owner_id = ?",
      arrayOf(ownerId),
      null,
      null,
      "started_at ASC, event_id ASC",
      "30"
    ).use { cursor ->
      while (cursor.moveToNext()) result += cursor.toPendingEvent()
    }
    return result
  }

  fun acknowledge(ownerId: String, eventIds: Collection<String>): Int {
    if (eventIds.isEmpty()) return 0
    var deleted = 0
    writableDatabase.beginTransaction()
    try {
      eventIds.distinct().forEach { id ->
        deleted += writableDatabase.delete(
          "pending_events",
          "owner_id = ? AND event_id = ?",
          arrayOf(ownerId, id)
        )
      }
      writableDatabase.setTransactionSuccessful()
    } finally {
      writableDatabase.endTransaction()
    }
    return deleted
  }

  fun reject(ownerId: String, eventIds: Collection<String>, reason: String): Int {
    if (eventIds.isEmpty()) return 0
    var moved = 0
    val db = writableDatabase
    db.beginTransaction()
    try {
      eventIds.distinct().forEach { eventId ->
        db.query(
          "pending_events",
          null,
          "owner_id = ? AND event_id = ?",
          arrayOf(ownerId, eventId),
          null,
          null,
          null
        ).use { cursor ->
          if (!cursor.moveToFirst()) return@use
          val values = ContentValues().apply {
            put("event_id", eventId)
            put("owner_id", ownerId)
            put("source", cursor.getString(cursor.getColumnIndexOrThrow("source")))
            val songId = cursor.getStringOrNull("song_id")
            if (songId != null) put("song_id", songId) else putNull("song_id")
            put("seconds", cursor.getInt(cursor.getColumnIndexOrThrow("seconds")).coerceIn(1, 60))
            put("started_at", cursor.getString(cursor.getColumnIndexOrThrow("started_at")))
            put("ended_at", cursor.getString(cursor.getColumnIndexOrThrow("ended_at")))
            put("reason", reason)
          }
          db.insertWithOnConflict("rejected_events", null, values, SQLiteDatabase.CONFLICT_IGNORE)
          moved += db.delete("pending_events", "owner_id = ? AND event_id = ?", arrayOf(ownerId, eventId))
        }
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
    return moved
  }

  fun rejectedCount(ownerId: String): Int {
    return readableDatabase.rawQuery(
      "SELECT COUNT(*) FROM rejected_events WHERE owner_id = ?",
      arrayOf(ownerId)
    ).use { cursor -> if (cursor.moveToFirst()) cursor.getInt(0) else 0 }
  }

  fun saveCheckpoint(checkpoint: PlaybackCheckpoint) {
    val values = ContentValues().apply {
      put("checkpoint_id", 1)
      put("owner_id", checkpoint.ownerId)
      put("source", checkpoint.source.name)
      put("track_id", checkpoint.trackId)
      if (checkpoint.source == MusicTrack.Source.ONLINE && checkpoint.songId != null) put("song_id", checkpoint.songId) else putNull("song_id")
      put("started_at_millis", checkpoint.startedAtMillis)
      put("accumulated_millis", checkpoint.accumulatedMillis)
    }
    writableDatabase.insertWithOnConflict(
      "playback_checkpoint",
      null,
      values,
      SQLiteDatabase.CONFLICT_REPLACE
    )
  }

  fun getCheckpoint(): PlaybackCheckpoint? {
    return readableDatabase.query("playback_checkpoint", null, "checkpoint_id = 1", null, null, null, null).use {
      if (!it.moveToFirst()) return@use null
      PlaybackCheckpoint(
        ownerId = it.getString(it.getColumnIndexOrThrow("owner_id")),
        source = MusicTrack.Source.valueOf(it.getString(it.getColumnIndexOrThrow("source"))),
        trackId = it.getString(it.getColumnIndexOrThrow("track_id")),
        songId = it.getStringOrNull("song_id"),
        startedAtMillis = it.getLong(it.getColumnIndexOrThrow("started_at_millis")),
        accumulatedMillis = it.getLong(it.getColumnIndexOrThrow("accumulated_millis"))
      )
    }
  }

  fun clearCheckpoint() {
    writableDatabase.delete("playback_checkpoint", "checkpoint_id = 1", null)
  }

  private fun findByUriAndSize(uri: String, byteSize: Long): LibraryItem? {
    return readableDatabase.query(
      "library",
      null,
      "uri = ? AND byte_size = ?",
      arrayOf(uri, byteSize.toString()),
      null,
      null,
      null,
      "1"
    ).use { if (it.moveToFirst()) it.toLibraryItem() else null }
  }

  private fun android.database.Cursor.toLibraryItem(): LibraryItem = LibraryItem(
    id = getString(getColumnIndexOrThrow("id")),
    uri = getString(getColumnIndexOrThrow("uri")),
    title = getString(getColumnIndexOrThrow("title")),
    artist = getString(getColumnIndexOrThrow("artist")),
    album = getStringOrNull("album"),
    durationSeconds = getLong(getColumnIndexOrThrow("duration_seconds")),
    artwork = getStringOrNull("artwork"),
    trackNumber = getInt(getColumnIndexOrThrow("track_number")),
    importedAt = getLong(getColumnIndexOrThrow("imported_at")),
    lastPlayedAt = getLongOrNull("last_played_at"),
    byteSize = getLong(getColumnIndexOrThrow("byte_size"))
  )

  private fun android.database.Cursor.toPendingEvent(): PendingListeningEvent = PendingListeningEvent(
    eventId = getString(getColumnIndexOrThrow("event_id")),
    source = MusicTrack.Source.valueOf(getString(getColumnIndexOrThrow("source"))),
    songId = getStringOrNull("song_id"),
    seconds = getInt(getColumnIndexOrThrow("seconds")),
    startedAt = getString(getColumnIndexOrThrow("started_at")),
    endedAt = getString(getColumnIndexOrThrow("ended_at"))
  )

  private fun android.database.Cursor.getStringOrNull(column: String): String? {
    val index = getColumnIndexOrThrow(column)
    return if (isNull(index)) null else getString(index)
  }

  private fun android.database.Cursor.getLongOrNull(column: String): Long? {
    val index = getColumnIndexOrThrow(column)
    return if (isNull(index)) null else getLong(index)
  }

  companion object {
    private const val DATABASE_NAME = "ecfc_music.db"
    private const val DATABASE_VERSION = 2

    @Volatile
    private var shared: MusicDatabase? = null

    fun get(context: Context): MusicDatabase = shared ?: synchronized(this) {
      shared ?: MusicDatabase(context.applicationContext).also { shared = it }
    }
  }
}
