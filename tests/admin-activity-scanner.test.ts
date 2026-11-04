import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const root = path.resolve(__dirname, '..')

test('activity scanner is capability-gated and never confirms a check-in before administrator review', () => {
  const scanner = readFileSync(path.join(root, 'app/admin/activity-scanner.tsx'), 'utf8')
  const activityDetail = readFileSync(path.join(root, 'app/event-center/[activityId].tsx'), 'utf8')
  assert.match(scanner, /module\.id === 'activities' && module\.available && module\.scopes\.includes\('activity_manage'\)/)
  assert.match(scanner, /access === 'allowed' && permission\?\.granted/)
  assert.match(scanner, /Alert\.alert\('确认核销'/)
  assert.match(scanner, /activityAdminApi\.confirm\(current\.activity\.id, current\.token, choices\)/)
  assert.match(activityDetail, /canManageActivities \? <Pressable[\s\S]*扫码核销/)
})
