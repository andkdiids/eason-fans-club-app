const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins')
const fs = require('node:fs')
const path = require('node:path')

const exclusions = [
  '<exclude domain="sharedpref" path="ecfc_music_state.xml"/>',
  '<exclude domain="database" path="ecfc_music.db"/>',
  '<exclude domain="database" path="ecfc_music.db-wal"/>',
  '<exclude domain="database" path="ecfc_music.db-shm"/>',
  '<exclude domain="file" path="ecfc-music-artwork/"/>',
].join('\n    ')
function extendBackupRules(source, extraction) {
  if (!source.includes('path="SecureStore"')) throw new Error('SECURE_STORE_BACKUP_EXCLUSIONS_MISSING')
  return extraction
    ? source.replace('</cloud-backup>', exclusions + '\n  </cloud-backup>').replace('</device-transfer>', exclusions + '\n  </device-transfer>')
    : source.replace('</full-backup-content>', exclusions + '\n</full-backup-content>')
}
module.exports = function withMusicLocalPrivacy(config) {
  config = withAndroidManifest(config, mod => {
    const app = mod.modResults.manifest.application[0].$
    app['android:fullBackupContent'] = '@xml/ecfc_music_backup_rules'
    app['android:dataExtractionRules'] = '@xml/ecfc_music_data_extraction_rules'
    return mod
  })
  return withDangerousMod(config, ['android', async mod => {
    const source = path.join(mod.modRequest.projectRoot, 'node_modules/expo-secure-store/android/src/main/res/xml')
    const target = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml')
    fs.mkdirSync(target, { recursive: true })
    for (const [from, to, extraction] of [['secure_store_backup_rules.xml', 'ecfc_music_backup_rules.xml', false], ['secure_store_data_extraction_rules.xml', 'ecfc_music_data_extraction_rules.xml', true]]) {
      fs.writeFileSync(path.join(target, to), extendBackupRules(fs.readFileSync(path.join(source, from), 'utf8'), extraction))
    }
    return mod
  }])
}
module.exports.extendBackupRules = extendBackupRules
