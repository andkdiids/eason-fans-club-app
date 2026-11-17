package expo.modules.ecfcmusic

import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import java.io.Serializable

data class AudioPickerOptions(
  val allowMultiple: Boolean = true
) : Serializable

class AudioPickerContract : AppContextActivityResultContract<AudioPickerOptions, List<Uri>> {
  override fun createIntent(context: Context, input: AudioPickerOptions): Intent =
    Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "audio/*"
      putExtra(Intent.EXTRA_ALLOW_MULTIPLE, input.allowMultiple)
      putExtra(
        Intent.EXTRA_MIME_TYPES,
        arrayOf(
          "audio/mpeg",
          "audio/flac",
          "audio/mp4",
          "audio/aac",
          "audio/wav",
          "audio/ogg"
        )
      )
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
    }

  override fun parseResult(input: AudioPickerOptions, resultCode: Int, intent: Intent?): List<Uri> {
    if (resultCode != android.app.Activity.RESULT_OK || intent == null) return emptyList()
    val result = buildList {
      intent.clipData?.let { clipData ->
        for (index in 0 until clipData.itemCount) add(clipData.getItemAt(index).uri)
      }
      if (isEmpty()) intent.data?.let(::add)
    }
    return result.distinct()
  }
}
