// Backport the vendor's Android listener lifetime fix without changing versions.
// Provenance and exact original/patched hashes are retained beside this script.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

function applyScreensFix(root) {
  const patch = require('./vendor/react-native-screens-4.26.2.json')
  const directory = path.join(root, 'node_modules/react-native-screens')
  const version = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8')).version
  if (version !== patch.version) throw new Error('Review the screens backport before changing its dependency version')
  const digest = text => crypto.createHash('sha256').update(text).digest('hex')
  // Validate every file before changing any: an unknown installation must fail closed.
  const pending = patch.files.map(file => {
    if (!/^(android\/src\/main\/cpp|cpp)\/[A-Za-z]+\.(cpp|h)$/.test(file.path)) throw new Error('Invalid vendor patch path')
    const destination = path.join(directory, file.path)
    const current = fs.readFileSync(destination, 'utf8').replace(/\r\n/g, '\n')
    const hash = digest(current)
    if (hash !== file.beforeSha256 && hash !== file.afterSha256) throw new Error('Unrecognized screens source: ' + file.path)
    if (digest(file.content) !== file.afterSha256) throw new Error('Vendor patch content digest mismatch')
    return { destination, content: file.content, changed: hash !== file.afterSha256 }
  })
  for (const file of pending) if (file.changed) fs.writeFileSync(file.destination, file.content)
  return pending.filter(file => file.changed).length
}

if (require.main === module) {
  console.log('Verified screens Android listener backport; changed files: ' + applyScreensFix(path.resolve(path.dirname(require.resolve('./apply-screens-fix.cjs')), '..')))
}
module.exports = { applyScreensFix }
