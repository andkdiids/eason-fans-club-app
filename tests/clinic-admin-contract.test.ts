import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('Clinic admin uses the permission-scoped center and shared admin endpoint', () => {
  const center = readFileSync('app/admin.tsx', 'utf8')
  const screen = readFileSync('app/admin/clinic.tsx', 'utf8')
  const api = readFileSync('src/api/clinic-admin.ts', 'utf8')
  assert.match(center, /module.id === 'clinic'.*\/admin\/clinic/)
  assert.match(screen, /useNativeAdminAccess\(\)/)
  assert.match(screen, /cause.status === 401 \|\| cause.status === 403/)
  assert.match(api, /const endpoint = '\/api\/admin\/clinic'/)
  assert.match(api, /new URLSearchParams\(\{ tab, page: String\(page\) \}\)/)
  assert.match(api, /authenticated: true/)
  assert.match(api, /apiClient.patch<.*>\(endpoint, change, authenticated\)/)
})

test('Clinic mutations occur inside confirmation and reject duplicate submissions', () => {
  const screen = readFileSync('app/admin/clinic.tsx', 'utf8')
  assert.match(screen, /Alert.alert[\s\S]*text: '确认'[\s\S]*if \(saving.current\) return[\s\S]*clinicAdminApi.update\(change\)/)
  assert.doesNotMatch(screen, /WebView|consultationCount\s*-=/)
})

test('Reported consultation removal sends only the report identifier through confirmation', () => {
  const screen = readFileSync('app/admin/clinic.tsx', 'utf8')
  assert.match(screen, /consultation\?\.status === 'ACTIVE'[\s\S]*confirm\('确认删除被举报会诊', \{\s*action: 'remove-reported-consultation', reportId: report.id,\s*\}\)/)
})

test('Native profile edit reads the version, confirms the mutation and re-reads the saved profile', () => {
  const client = readFileSync('src/api/admin-workbench.ts', 'utf8')
  const workbench = readFileSync('app/admin/module/[module].tsx', 'utf8')
  assert.match(client, /view=profile-edit/)
  assert.match(client, /action: 'updateMobileProfile'/)
  assert.match(workbench, /case 'user-profile-save'[\s\S]*selectedDetail\?\.updatedAt[\s\S]*updateUserProfile[\s\S]*await adminWorkbenchApi.userDetail\(itemId\)/)
  assert.match(workbench, /'user-profile-save': \['确认保存用户资料'/)
  assert.match(workbench, /cause.status === 409/)
})

test('Native user operation history is keyed to the administrator, target and range', () => {
  const sheet = readFileSync('src/components/admin/AdminRecordActionSheet.tsx', 'utf8')
  const list = readFileSync('src/components/admin/AdminUserTimeline.tsx', 'utf8')
  const client = readFileSync('src/api/admin-user-timeline.ts', 'utf8')
  assert.match(sheet, /timeline\?\.accountId === user\?\.id && timeline\?\.targetId === id/)
  assert.match(sheet, /key=\{JSON.stringify\(\[timeline.accountId, timeline.targetId, timeline.days\]\)\}/)
  assert.match(list, /cause.status === 401 \|\| cause.status === 403[\s\S]*setEvents\(\[\]\)/)
  assert.match(list, /unique.set\(event.id, event\)/)
  assert.match(client, /view: 'timeline', projection: 'mobile'/)
  assert.match(client, /authenticated: true/)
})
