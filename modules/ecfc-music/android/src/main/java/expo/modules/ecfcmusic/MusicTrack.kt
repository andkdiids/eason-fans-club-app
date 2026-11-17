package expo.modules.ecfcmusic

import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import java.io.File
import java.util.Locale

/**
 * A validated, in-memory track. Authentication headers intentionally never
 * leave this object and are not represented by any persisted or JS state map.
 */
data class MusicTrack(
  val id: String,
  val source: Source,
  val uri: String,
  val title: String,
  val artist: String,
  val album: String?,
  val artwork: String?,
  val headers: Map<String, String>,
  val maxDurationSeconds: Int?
) {
  enum class Source { ONLINE, LOCAL }

  val key: String
    get() = "$source:$id"

  val mediaId: String
    get() = key

  fun toSafeMap(): Map<String, Any?> = linkedMapOf(
    "id" to id,
    "source" to source.name,
    "uri" to uri,
    "title" to title,
    "artist" to artist,
    "album" to album,
    "artwork" to artwork,
    "maxDuration" to maxDurationSeconds
  )

  fun toMediaItem(): MediaItem {
    val artworkUri = artwork?.let { value ->
      if (value.startsWith("/")) Uri.fromFile(File(value)) else Uri.parse(value)
    }
    val metadata = MediaMetadata.Builder()
      .setTitle(title)
      .setArtist(artist)
      .setAlbumTitle(album)
      .setArtworkUri(artworkUri)
      .build()
    val builder = MediaItem.Builder()
      .setMediaId(mediaId)
      .setUri(uri)
      .setMediaMetadata(metadata)
    maxDurationSeconds?.let {
      builder.setClippingConfiguration(
        MediaItem.ClippingConfiguration.Builder()
          .setEndPositionMs(it * 1_000L)
          .build()
      )
    }
    return builder.build()
  }

  companion object {
    private const val ONLINE_HOST = "ecfc.fans"
    private const val ONLINE_PREFIX = "/api/music/"
    private const val ONLINE_SUFFIX = "/audio"

    fun parse(raw: Map<String, Any?>): MusicTrack {
      val id = raw.requiredString("id", "INVALID_TRACK_ID")
      require(id.length <= 256) { "INVALID_TRACK_ID" }

      val source = when (raw.requiredString("source", "INVALID_TRACK_SOURCE").uppercase(Locale.US)) {
        "ONLINE" -> Source.ONLINE
        "LOCAL" -> Source.LOCAL
        else -> throw IllegalArgumentException("INVALID_TRACK_SOURCE")
      }
      val uri = raw.requiredString("uri", "INVALID_TRACK_URI")
      val parsedUri = Uri.parse(uri)
      if (parsedUri.scheme.equals("http", ignoreCase = true)) {
        throw IllegalArgumentException("INSECURE_AUDIO_URI")
      }
      if (parsedUri.scheme.isNullOrBlank()) {
        throw IllegalArgumentException("INVALID_TRACK_URI")
      }

      when (source) {
        Source.ONLINE -> require(isAllowedOnlineUri(parsedUri)) { "ONLINE_AUDIO_URI_NOT_ALLOWED" }
        Source.LOCAL -> require(
          parsedUri.scheme.equals("content", true) || parsedUri.scheme.equals("file", true)
        ) { "LOCAL_AUDIO_URI_NOT_ALLOWED" }
      }

      val headers = parseHeaders(raw["headers"])
      require(source == Source.ONLINE || headers.isEmpty()) { "LOCAL_HEADERS_NOT_ALLOWED" }
      if (source == Source.ONLINE && headers.isNotEmpty()) {
        require(isFirstPartyProtectedUri(parsedUri)) { "SENSITIVE_HEADERS_REQUIRE_FIRST_PARTY_AUDIO" }
      }
      // All sensitive requests remain on the exact first-party endpoint. The
      // service also disables cross-protocol redirects for these requests.
      headers.keys.firstOrNull { it.equals("authorization", ignoreCase = true) }?.let {
        require(source == Source.ONLINE && isFirstPartyProtectedUri(parsedUri)) {
          "AUTHORIZATION_URI_NOT_ALLOWED"
        }
      }

      val maxDuration = (raw["maxDuration"] ?: raw["maxDurationSeconds"]).asIntOrNull()
      require(maxDuration == null || maxDuration in 1..60) { "MAX_DURATION_EXCEEDED" }

      return MusicTrack(
        id = id,
        source = source,
        uri = uri,
        title = (raw.optionalString("title")?.takeIf(String::isNotBlank) ?: "未知歌曲").take(256),
        artist = (raw.optionalString("artist")?.takeIf(String::isNotBlank) ?: "未知歌手").take(256),
        album = (raw.optionalString("album")?.takeIf(String::isNotBlank) ?: "未知专辑").take(512),
        artwork = raw.optionalString("artwork"),
        headers = headers,
        maxDurationSeconds = maxDuration
      )
    }

    fun isAllowedOnlineUri(uri: Uri): Boolean {
      if (!uri.scheme.equals("https", ignoreCase = true)) return false
      if (uri.authority?.contains('@') == true) return false
      // Public previews may be served by the first-party media CDN or by an
      // HTTPS URL returned by the existing API. Authentication headers are
      // separately restricted to isFirstPartyProtectedUri below.
      return !uri.host.isNullOrBlank()
    }

    fun isFirstPartyProtectedUri(uri: Uri): Boolean {
      if (!uri.scheme.equals("https", ignoreCase = true)) return false
      if (!uri.host.equals(ONLINE_HOST, ignoreCase = true)) return false
      if (uri.authority?.contains('@') == true) return false
      if (uri.port != -1 || !uri.query.isNullOrEmpty() || !uri.fragment.isNullOrEmpty()) return false
      val segments = uri.pathSegments
      return segments.size == 6 &&
        segments[0] == "api" &&
        segments[1] == "music" &&
        segments[2] == "songs" &&
        segments[3].isNotBlank() &&
        segments[4] == "playback" &&
        segments[5] == "audio"
    }

    private fun parseHeaders(raw: Any?): Map<String, String> {
      val map = raw as? Map<*, *> ?: return emptyMap()
      return map.entries.associate { (key, value) ->
        val headerName = key?.toString()?.trim().orEmpty()
        require(headerName.isNotEmpty() && headerName.length <= 128) { "INVALID_TRACK_HEADERS" }
        val headerValue = value?.toString()?.trim().orEmpty()
        require(headerValue.length <= 4_096) { "INVALID_TRACK_HEADERS" }
        val normalizedName = headerName.lowercase(Locale.US)
        if (normalizedName in SENSITIVE_HEADERS && normalizedName !in ALLOWED_FIRST_PARTY_SENSITIVE_HEADERS) {
          throw IllegalArgumentException("UNSUPPORTED_AUTH_HEADER")
        }
        headerName to headerValue
      }
    }

    private fun Map<String, Any?>.requiredString(key: String, error: String): String =
      optionalString(key)?.takeIf(String::isNotBlank) ?: throw IllegalArgumentException(error)

    private fun Map<String, Any?>.optionalString(key: String): String? =
      this[key]?.toString()

    private fun Any?.asIntOrNull(): Int? = when (this) {
      null -> null
      is Number -> toDouble().toInt()
      else -> toString().toDoubleOrNull()?.toInt()
    }

    private val ALLOWED_FIRST_PARTY_SENSITIVE_HEADERS = setOf(
      "authorization",
      "x-ecfc-client",
      "x-ecfc-app-version",
      "x-ecfc-beta-token",
      "x-ecfc-beta-installation-id"
    )

    private val SENSITIVE_HEADERS = setOf(
      "authorization",
      "cookie",
      "proxy-authorization",
      "x-api-key",
      "x-auth-token",
      "x-access-token",
      "x-ecfc-client",
      "x-ecfc-app-version",
      "x-ecfc-beta-token",
      "x-ecfc-beta-installation-id"
    )
  }
}
