const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins')
const fs = require('node:fs')
const path = require('node:path')

const privatePaths = [
  { domain: 'sharedpref', path: 'ecfc_music_state.xml' },
  { domain: 'database', path: 'ecfc_music.db' },
  { domain: 'database', path: 'ecfc_music.db-wal' },
  { domain: 'database', path: 'ecfc_music.db-shm' },
  { domain: 'file', path: 'ecfc-music-artwork/' },
]
function extendBackupRules(source, extraction) {
  if (!source.includes('path="SecureStore"')) throw new Error('SECURE_STORE_BACKUP_EXCLUSIONS_MISSING')
  const sectionPattern = extraction
    ? /<(cloud-backup|device-transfer)\b[^>]*>[\s\S]*?<\/\1>/g
    : /<(full-backup-content)\b[^>]*>[\s\S]*?<\/\1>/g
  return source.replace(sectionPattern, (section, tag) => {
    const includes = [...section.matchAll(/<include\b[^>]*domain="([^"]+)"[^>]*path="([^"]+)"[^>]*\/>/g)]
    // An include list excludes all other domains already. Adding an exclude
    // outside those inclusions is invalid Android backup configuration.
    const exclusions = privatePaths.filter(item => !includes.length || includes.some(include =>
      include[1] === item.domain && (include[2] === '.' || item.path === include[2] || item.path.startsWith(include[2].replace(/\/$/, '') + '/'))))
      .map(item => `    <exclude domain="${item.domain}" path="${item.path}"/>`).join('\n')
    return section.replace(`</${tag}>`, `${exclusions}\n  </${tag}>`)
  })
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
