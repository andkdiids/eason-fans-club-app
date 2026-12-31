import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
const source=readFileSync('app/(tabs)/notifications.tsx','utf8')
test('notification header title centers against full viewport, not changing action widths; follow has no right content',()=>{
 assert.match(source,/headerCenter:\{position:'absolute',left:0,right:0,top:0,bottom:0,justifyContent:'center',alignItems:'center'\}/)
 assert.match(source,/scope!=='follow'&&loaded&&unreadCount>0\?<View style=\{styles.headerRight\}/)
 assert.doesNotMatch(source,/已全部读完/)
})
test('initial notification load uses one stable skeleton and no pull-refresh spinner; manual pull alone refreshes',()=>{
 assert.match(source,/if \(manual\) setRefreshing\(true\)\s+else if \(!replace\) setLoading\(true\)/)
 assert.match(source,/ListEmptyComponent=\{!loaded&&!errorMessage \? <NotificationListSkeleton \/>/)
 assert.match(source,/onRefresh=\{replying\?undefined:\(\)=>void load\(1,true,true\)\}/)
 assert.match(source,/displayReadCache\.peek<NotificationsResponse>\(cacheKey, 60_000\)/)
 assert.match(source,/displayReadCache\.read\(cacheKey,request,15_000,manual\|\|force\)/)
 assert.match(source,/displayReadCache\.forget\(cacheKey\);readPending\.current\.add\(key\)/)
 assert.match(source,/ownerGeneration\.current===apiClient\.getSessionGeneration\(\)/)
})
