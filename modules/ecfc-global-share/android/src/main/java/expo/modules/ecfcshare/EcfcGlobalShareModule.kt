package expo.modules.ecfcshare

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class EcfcGlobalShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("EcfcGlobalShare")

    AsyncFunction("shareImage") Coroutine { fileUri: String, title: String, message: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val activity = appContext.currentActivity ?: throw IllegalStateException("SHARE_ACTIVITY_UNAVAILABLE")
      val parsed = Uri.parse(fileUri)
      require(parsed.scheme == "file" && parsed.path != null) { "INVALID_SHARE_FILE" }
      val file = File(parsed.path!!).canonicalFile
      val cacheRoot = context.cacheDir.canonicalFile
      require(file.isFile && file.length() > 0 && file.path.startsWith(cacheRoot.path + File.separator)) { "INVALID_SHARE_FILE" }

      val contentUri = FileProvider.getUriForFile(context, "${context.packageName}.FileSystemFileProvider", file)
      val sendIntent = Intent(Intent.ACTION_SEND).apply {
        type = "image/png"
        putExtra(Intent.EXTRA_STREAM, contentUri)
        putExtra(Intent.EXTRA_TEXT, message)
        putExtra(Intent.EXTRA_SUBJECT, title)
        clipData = ClipData.newUri(context.contentResolver, title, contentUri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      withContext(Dispatchers.Main) {
        activity.startActivity(Intent.createChooser(sendIntent, title).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
      }
      true
    }

    AsyncFunction("shareTextLink") Coroutine { title: String, message: String ->
      val activity = appContext.currentActivity ?: throw IllegalStateException("SHARE_ACTIVITY_UNAVAILABLE")
      val sendIntent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, message)
        putExtra(Intent.EXTRA_SUBJECT, title)
      }
      withContext(Dispatchers.Main) {
        activity.startActivity(Intent.createChooser(sendIntent, title))
      }
      true
    }
  }
}
