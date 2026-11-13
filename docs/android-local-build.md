# Local Android builds

Use a dedicated physical build mirror with dependencies installed from the project lockfile and a generated `android/` directory. Keep the development worktree and previous APKs intact. Reuse the same mirror for later incremental builds only after deliberately refreshing its source files.

For fast development, the Debug task does not read the release keystore or credentials:

```powershell
powershell -NoProfile -NonInteractive -File .\scripts\android-build.ps1 -Mode Debug -AndroidProjectRoot E:\b18r\android
```

One-time setup for unattended Release builds: under the Windows account that will run the build, use Credential Manager > Windows Credentials > Add a generic credential to create `ECFC.Android.Release.Store` and `ECFC.Android.Release.Key`. Use `ecfc-beta-release` as the username for each, with the existing keystore and key passwords respectively. Enter passwords only in the Windows credential UI. Do not store them in the repository, shell history, logs, CI, or command arguments. These entries are accessible to processes running as that Windows user, so protect the account and machine. Scheduled tasks must run as the same user with the user profile available.

Check the non-interactive credential environment and Gradle signing configuration without assembling an APK:

```powershell
powershell -NoProfile -NonInteractive -File .\scripts\android-build.ps1 -Mode CredentialCheck -AndroidProjectRoot E:\b18r\android -KeystorePath C:\Users\Eason\ecfc-release\ecfc-release.jks
```

Build and independently verify a signed APK:

```powershell
powershell -NoProfile -NonInteractive -File .\scripts\android-build.ps1 -Mode Release -AndroidProjectRoot E:\b18r\android -KeystorePath C:\Users\Eason\ecfc-release\ecfc-release.jks -OutputDirectory E:\ECFC-Release-Artifacts -BuildLabel beta18
```

Only the subprocess environment holds the credentials during a Release task. The script removes them in `finally`, fails when either credential is missing, checks the official certificate fingerprint and package/version, checks for the embedded JS bundle, and refuses to overwrite the output APK. A successful build is not device QA or a production release.

## Current release policy

Follow [the default development and release process](RELEASE_PROCESS.md) before a build or publication. Reuse the existing signing/build/COS/CAS tooling and the workspaces authorized for the task. Historical example paths and one-time setup instructions do not require creating a new mirror, new workflow, or extra approval on every release. A build alone does not prove device QA or production publication.
