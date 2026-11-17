package expo.modules.ecfcmusic

import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import java.io.File
import java.io.FileOutputStream
import java.util.Locale

data class ImportBatchResult(
  val imported: Int,
  val skipped: Int,
  val failed: Int,
  val errors: List<Map<String, Any?>>
) {
  fun toMap(): Map<String, Any?> = linkedMapOf(
    "imported" to imported,
    "skipped" to skipped,
    "failed" to failed,
    "errors" to errors
  )
}

class MusicLibraryImporter(
  private val context: Context,
  private val database: MusicDatabase,
  private val stateStore: MusicStateStore
) {
  fun importUris(uris: List<Uri>): ImportBatchResult {
    var imported = 0
    var skipped = 0
    var failed = 0
    val errors = mutableListOf<Map<String, Any?>>()
    val total = uris.size

    stateStore.setImportProgress(
      linkedMapOf("active" to true, "completed" to 0, "total" to total, "current" to null, "error" to null)
    )
    try {
      uris.forEachIndexed { index, uri ->
        stateStore.setImportProgress(
          linkedMapOf(
            "active" to true,
            "completed" to index,
            "total" to total,
            "current" to index,
            "error" to null
          )
        )
        try {
          when (importOne(uri)) {
            ImportOutcome.IMPORTED -> imported++
            ImportOutcome.SKIPPED -> skipped++
          }
        } catch (error: Exception) {
          failed++
          val message = readableError(error)
          errors += linkedMapOf("index" to index, "error" to message)
        }
        stateStore.setImportProgress(
          linkedMapOf(
            "active" to true,
            "completed" to index + 1,
            "total" to total,
            "current" to null,
            "error" to errors.lastOrNull()?.get("error")
          )
        )
      }
    } finally {
      stateStore.setImportProgress(
        linkedMapOf(
          "active" to false,
          "completed" to total,
          "total" to total,
          "current" to null,
          "error" to errors.lastOrNull()?.get("error")
        )
      )
    }
    return ImportBatchResult(imported, skipped, failed, errors)
  }

  private fun importOne(uri: Uri): ImportOutcome {
    require(uri.scheme.equals("content", true) || uri.scheme.equals("file", true)) {
      "INVALID_AUDIO_URI"
    }
    val declaredMime = runCatching { context.contentResolver.getType(uri)?.lowercase(Locale.US) }.getOrNull()
    val selectedName = runCatching { context.contentResolver.query(uri, arrayOf("_display_name"), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    } }.getOrNull()
    val inferredMime = mimeFromExtension(selectedName ?: uri.toString())
    require(isAcceptedMime(declaredMime.orEmpty()) || isAcceptedMime(inferredMime)) { "UNSUPPORTED_AUDIO_MIME" }

    if (uri.scheme.equals("content", true)) {
      try {
        context.contentResolver.takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
      } catch (error: SecurityException) {
        throw IllegalArgumentException("PERSISTABLE_READ_PERMISSION_FAILED", error)
      }
    }

    require(isReadable(uri)) { "AUDIO_URI_UNREADABLE" }

    val byteSize = runCatching {
      context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length }
    }.getOrNull() ?: -1L
    if (database.getLibraryItemByUriAndSize(uri.toString(), byteSize) != null) return ImportOutcome.SKIPPED

    val id = java.util.UUID.randomUUID().toString()
    val retriever = MediaMetadataRetriever()
    var artworkPath: String? = null
    try {
      val metadataReady = runCatching { retriever.setDataSource(context, uri) }.isSuccess
      val title = if (metadataReady) runCatching {
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE)
      }.getOrNull()?.takeIf(String::isNotBlank) else null
      val artist = if (metadataReady) runCatching {
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST)
      }.getOrNull()?.takeIf(String::isNotBlank) else null
      val album = if (metadataReady) runCatching {
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM)
      }.getOrNull()?.takeIf(String::isNotBlank) else null
      val durationMs = if (metadataReady) runCatching {
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
      }.getOrNull() ?: 0L else 0L
      val trackNumber = if (metadataReady) runCatching {
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_CD_TRACK_NUMBER)
          ?.substringBefore('/')?.toIntOrNull()
      }.getOrNull() ?: 0 else 0
      artworkPath = if (metadataReady) runCatching { saveArtwork(id, retriever.embeddedPicture) }.getOrNull() else null
      database.importLibraryItem(
        uri = uri.toString(),
        byteSize = byteSize,
        title = (title ?: runCatching { displayName(uri) }.getOrDefault("未知歌曲")).take(256),
        artist = (artist ?: "未知歌手").take(256),
        album = (album ?: "未知专辑").take(512),
        durationSeconds = (durationMs / 1_000L).coerceAtLeast(0),
        artwork = artworkPath,
        trackNumber = trackNumber
      )
      return ImportOutcome.IMPORTED
    } catch (error: Exception) {
      artworkPath?.let { File(it).delete() }
      throw IllegalArgumentException("AUDIO_METADATA_READ_FAILED", error)
    } finally {
      retriever.release()
    }
  }

  private fun isReadable(uri: Uri): Boolean = runCatching {
    if (uri.scheme.equals("file", true)) {
      File(uri.path ?: return@runCatching false).inputStream().use { it.read() >= -1 }
    } else {
      context.contentResolver.openInputStream(uri)?.use { it.read() >= -1 } == true
    }
  }.getOrDefault(false)

  private fun saveArtwork(id: String, bytes: ByteArray?): String? {
    if (bytes == null || bytes.isEmpty()) return null
    if (bytes.size > MAX_ARTWORK_BYTES) return null
    val directory = File(context.filesDir, ARTWORK_DIR).apply { mkdirs() }
    val file = File(directory, "$id.jpg")
    FileOutputStream(file).use { it.write(bytes) }
    return file.absolutePath
  }

  private fun displayName(uri: Uri): String {
    val name = context.contentResolver.query(uri, arrayOf("_display_name"), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    }
    return name?.substringBeforeLast('.')?.takeIf(String::isNotBlank)?.take(256) ?: "未知歌曲"
  }

  private fun mimeFromExtension(value: String): String {
    return when (value.substringBefore('?').substringAfterLast('.').lowercase(Locale.US)) {
      "mp3" -> "audio/mpeg"
      "flac" -> "audio/flac"
      "m4a", "mp4" -> "audio/mp4"
      "aac" -> "audio/aac"
      "wav" -> "audio/wav"
      "ogg", "oga" -> "audio/ogg"
      else -> "application/octet-stream"
    }
  }

  private fun isAcceptedMime(mime: String): Boolean = when (mime) {
    "audio/mpeg", "audio/mp3", "audio/x-mp3",
    "audio/flac", "audio/x-flac",
    "audio/mp4", "audio/m4a", "audio/x-m4a",
    "audio/aac", "audio/aacp", "audio/x-hx-aac-adts",
    "audio/wav", "audio/x-wav", "audio/wave",
    "audio/ogg", "application/ogg" -> true
    else -> false
  }

  private fun readableError(error: Exception): String = when (error.message) {
    "INVALID_AUDIO_URI" -> "请通过系统文件选择器选择本地音频。"
    "UNSUPPORTED_AUDIO_MIME" -> "暂不支持该文件，请选择 MP3、FLAC、M4A、AAC、WAV 或 OGG 音频。"
    "PERSISTABLE_READ_PERMISSION_FAILED" -> "无法保留文件读取授权，请在系统文件选择器中重新选择。"
    "AUDIO_URI_UNREADABLE" -> "文件已不可读取或授权失效，请重新选择文件。"
    "AUDIO_METADATA_READ_FAILED" -> "无法保存本地音乐记录，请检查设备可用空间后重试。"
    else -> "该文件导入失败，请检查文件及读取授权后重试。"
  }

  private enum class ImportOutcome { IMPORTED, SKIPPED }

  companion object {
    private const val ARTWORK_DIR = "ecfc-music-artwork"
    private const val MAX_ARTWORK_BYTES = 4 * 1024 * 1024
  }
}
