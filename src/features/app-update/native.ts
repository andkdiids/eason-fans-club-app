import { requireOptionalNativeModule } from 'expo'
import { Platform } from 'react-native'
import type { InstalledVersion } from './model'

type AndroidUpdateNative = {
  getInstalledVersion(): Promise<InstalledVersion>
  verifyApk(uri: string, expectedVersionCode: number, expectedSha256: string): Promise<boolean>
  canRequestInstall(): Promise<boolean>
  openInstallSettings(): Promise<void>
  openInstaller(uri: string, expectedVersionCode: number, expectedSha256: string): Promise<void>
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<AndroidUpdateNative>('EcfcAppUpdate') : null

function installer(): AndroidUpdateNative {
  if (!native) throw new Error('UPDATE_INSTALLER_UNAVAILABLE')
  return native
}

export const androidUpdateNative = {
  getInstalledVersion: () => installer().getInstalledVersion(),
  verifyApk: async (uri: string, versionCode: number, sha256: string) => {
    if (!await installer().verifyApk(uri, versionCode, sha256)) throw new Error('INVALID_APK')
  },
  canRequestInstall: () => installer().canRequestInstall(),
  openInstallSettings: () => installer().openInstallSettings(),
  openInstaller: (uri: string, versionCode: number, sha256: string) => installer().openInstaller(uri, versionCode, sha256),
}
