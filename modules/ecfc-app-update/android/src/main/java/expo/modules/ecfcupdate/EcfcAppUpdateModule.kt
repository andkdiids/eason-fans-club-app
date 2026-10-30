package expo.modules.ecfcupdate

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest

private const val APP_PACKAGE = "fans.ecfc.app"
private const val RELEASE_CERT_SHA256 = "12954323F60A594D2AB69DCB93112E8EB0A63344B11C03DAB5FCCA51A3FCD52B"

class EcfcAppUpdateModule : Module() {
  private fun context(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("EcfcAppUpdate")

    AsyncFunction("getInstalledVersion") {
      val context = context()
      val info = context.packageManager.getPackageInfo(context.packageName, 0)
      mapOf("packageName" to context.packageName, "versionName" to (info.versionName ?: ""), "versionCode" to versionCode(info))
    }

    AsyncFunction("verifyApk") Coroutine { fileUri: String, expectedVersionCode: Long, expectedSha256: String ->
      withContext(Dispatchers.IO) { verifyApk(context(), fileUri, expectedVersionCode, expectedSha256) }
      true
    }

    AsyncFunction("canRequestInstall") {
      val context = context()
      Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()
    }

    AsyncFunction("openInstallSettings") Coroutine { ->
      val context = context()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        withContext(Dispatchers.Main) { context.startActivity(intent) }
      }
    }

    AsyncFunction("openInstaller") Coroutine { fileUri: String, expectedVersionCode: Long, expectedSha256: String ->
      val context = context()
      val file = withContext(Dispatchers.IO) { verifyApk(context, fileUri, expectedVersionCode, expectedSha256) }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
        throw IllegalStateException("INSTALL_PERMISSION_REQUIRED")
      }
      // Reuse Expo FileSystem's existing non-exported FileProvider for cache files.
      val contentUri = FileProvider.getUriForFile(context, "${context.packageName}.FileSystemFileProvider", file)
      val intent = Intent(Intent.ACTION_VIEW)
        .setDataAndType(contentUri, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      withContext(Dispatchers.Main) { context.startActivity(intent) }
    }
  }

  private fun verifyApk(context: Context, fileUri: String, expectedVersionCode: Long, expectedSha256: String): File {
    val uri = Uri.parse(fileUri)
    require(uri.scheme == "file" && uri.path != null) { "INVALID_UPDATE_FILE" }
    val file = File(uri.path!!).canonicalFile
    val allowedDirectory = File(context.cacheDir, "ecfc-updates").canonicalFile
    require(file.parentFile == allowedDirectory && file.name.endsWith(".apk") && file.isFile && file.length() > 0) { "INVALID_UPDATE_FILE" }
    require(expectedSha256.matches(Regex("^[a-fA-F0-9]{64}$"))) { "APK_SHA256_MISMATCH" }
    val expectedDigest = expectedSha256.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
    if (!MessageDigest.isEqual(sha256(file), expectedDigest)) {
      file.delete()
      throw IllegalArgumentException("APK_SHA256_MISMATCH")
    }
    val pm = context.packageManager
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
    val installed = pm.getPackageInfo(context.packageName, flags)
    val archive = pm.getPackageArchiveInfo(file.absolutePath, flags) ?: throw IllegalArgumentException("INVALID_APK")
    require(context.packageName == APP_PACKAGE && archive.packageName == APP_PACKAGE) { "APK_PACKAGE_MISMATCH" }
    require(expectedVersionCode > versionCode(installed) && versionCode(archive) == expectedVersionCode) { "APK_VERSION_MISMATCH" }
    require(signerFingerprint(installed) == RELEASE_CERT_SHA256 && signerFingerprint(archive) == RELEASE_CERT_SHA256) { "APK_SIGNATURE_MISMATCH" }
    return file
  }

  private fun sha256(file: File): ByteArray {
    val digest = MessageDigest.getInstance("SHA-256")
    FileInputStream(file).use { input ->
      val buffer = ByteArray(64 * 1024)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        if (read > 0) digest.update(buffer, 0, read)
      }
    }
    return digest.digest()
  }

  private fun versionCode(info: PackageInfo): Long = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()

  @Suppress("DEPRECATION")
  private fun signerFingerprint(info: PackageInfo): String? {
    val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.signingInfo?.apkContentsSigners else info.signatures
    if (signatures == null || signatures.size != 1) return null
    return MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray()).joinToString("") { "%02X".format(it.toInt() and 0xff) }
  }
}
