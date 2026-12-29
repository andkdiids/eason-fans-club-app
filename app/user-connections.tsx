import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import { profileApi } from '@/src/api/profile'
import { profileFromRecord } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { formatPublicUid, profileRouteForUid } from '@/src/lib/user-identity'
import type { MobileProfile } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

type ConnectionKind = 'followers' | 'following'
const PAGE_SIZE = 20
const BACK_ICON = { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }
const NEXT_ICON = { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }

function recordsFrom(value: unknown): Record<string, unknown>[] {
  if (!value || typeof value !== 'object') return []
  const response = value as Record<string, unknown>
  const records = Array.isArray(response.users) ? response.users : Array.isArray(response.items) ? response.items : []
  return records.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return []
    const record = item as Record<string, unknown>
    const user = record.user && typeof record.user === 'object' && !Array.isArray(record.user) ? record.user as Record<string, unknown> : record
    return [user]
  })
}

function responsePage(value: unknown, fallback: number) {
  if (!value || typeof value !== 'object') return fallback
  const response = value as Record<string, unknown>
  const pagination = response.pagination && typeof response.pagination === 'object' ? response.pagination as Record<string, unknown> : null
  const page = pagination?.page ?? response.page
  return typeof page === 'number' && Number.isInteger(page) && page > 0 ? page : fallback
}

function responseHasMore(value: unknown) {
  if (!value || typeof value !== 'object') return false
  const response = value as Record<string, unknown>
  const pagination = response.pagination && typeof response.pagination === 'object' ? response.pagination as Record<string, unknown> : null
  const hasMore = pagination?.hasMore ?? response.hasMore
  return hasMore === true
}

export default function UserConnectionsScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { user } = useAuth()
  const currentUserUid = user?.uid
  const currentUserId = user?.id
  const params = useLocalSearchParams<{ uid?: string; kind?: string }>()
  const uidValue = Array.isArray(params.uid) ? params.uid[0] : params.uid
  const kindValue = Array.isArray(params.kind) ? params.kind[0] : params.kind
  const numericUid = Number(uidValue)
  const kind: ConnectionKind | null = kindValue === 'followers' || kindValue === 'following' ? kindValue : null
  const validRoute = Number.isSafeInteger(numericUid) && numericUid > 0 && kind !== null
  const [ownerName, setOwnerName] = useState('院友')
  const [people, setPeople] = useState<MobileProfile[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [requestRevision, setRequestRevision] = useState(0)
  const internalOwnerId = useRef<string | null>(null)
  const requestSerial = useRef(0)
  const moreLock = useRef(false)

  const load = useCallback(async (requestedPage = 1, append = false) => {
    if (!validRoute || !kind) return
    if (append && moreLock.current) return
    if (append) {
      moreLock.current = true
      setLoadingMore(true)
    } else if (requestedPage === 1) {
      setLoading(true)
      setError(null)
      if (!append) setPeople([])
    }
    const serial = ++requestSerial.current
    try {
      let ownerId = internalOwnerId.current
      if (!ownerId || requestedPage === 1) {
        let record: Record<string, unknown> | null = null
        if (currentUserUid === numericUid) {
          record = (await profileApi.me()).profile
        } else {
          const result = await profileApi.lookup(numericUid)
          record = result.results[0] || null
        }
        ownerId = record ? (profileFromRecord(record).id || (currentUserUid === numericUid ? currentUserId || null : null)) : null
        if (!ownerId) throw new Error('PROFILE_NOT_AVAILABLE')
        internalOwnerId.current = ownerId
        if (typeof record?.displayName === 'string' || typeof record?.nickname === 'string') {
          setOwnerName(String(record.displayName || record.nickname))
        }
      }

      const response = await profileApi.connections(ownerId, kind, requestedPage, PAGE_SIZE)
      const nextPeople = recordsFrom(response).map(profileFromRecord).filter((person) => person.id && person.uid > 0)
      if (serial !== requestSerial.current) return
      setPeople((current) => {
        const merged = append ? [...current, ...nextPeople] : nextPeople
        const seen = new Set<string>()
        return merged.filter((person) => {
          if (seen.has(person.id)) return false
          seen.add(person.id)
          return true
        })
      })
      setPage(responsePage(response, requestedPage))
      setHasMore(responseHasMore(response))
      setError(null)
    } catch {
      if (serial === requestSerial.current) setError('列表暂时无法加载，请重试。')
    } finally {
      if (serial === requestSerial.current) {
        setLoading(false)
        setRefreshing(false)
        setLoadingMore(false)
        moreLock.current = false
      }
    }
  }, [currentUserId, currentUserUid, kind, numericUid, validRoute])

  useEffect(() => {
    internalOwnerId.current = null
    setPeople([])
    setPage(0)
    setHasMore(false)
    void load(1)
    return () => { requestSerial.current += 1 }
  }, [load, requestRevision])

  const title = kind === 'followers' ? '粉丝' : '关注'
  if (!validRoute) return <Screen><ErrorView title="页面无法打开" message="用户标识或列表类型无效。" /></Screen>

  return (
    <Screen>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回个人主页" hitSlop={8} onPress={() => router.back()} style={styles.headerButton}>
          <SymbolView name={BACK_ICON} tintColor={theme.colors.text} size={19} />
        </Pressable>
        <View style={styles.headerTitleBlock}>
          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>{title}</Text>
          <Text numberOfLines={1} style={[styles.ownerName, { color: theme.colors.textMuted }]}>{ownerName} · UID {formatPublicUid(numericUid)}</Text>
        </View>
        <View style={styles.headerButton} />
      </View>
      {loading && !people.length ? (
        <View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在加载{title}…</Text></View>
      ) : error && !people.length ? (
        <ErrorView title="加载失败" message={error} onRetry={() => setRequestRevision((value) => value + 1)} />
      ) : (
        <FlatList
          data={people}
          keyExtractor={(person) => person.id}
          onEndReached={() => {
            if (hasMore && !loadingMore && !refreshing) void load(page + 1, true)
          }}
          onEndReachedThreshold={0.45}
          onRefresh={() => {
            setRefreshing(true)
            void load(1)
          }}
          refreshing={refreshing}
          ListEmptyComponent={<EmptyView message={title === '粉丝' ? '还没有粉丝' : '还没有关注其他院友'} />}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : error ? <Text style={[styles.inlineError, { color: theme.colors.textMuted }]}>{error}</Text> : null}
          renderItem={({ item }) => {
            const displayName = item.displayName || item.nickname
            const route = profileRouteForUid(item.uid)
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`查看${displayName}的个人主页，UID ${formatPublicUid(item.uid)}`}
                disabled={!route}
                onPress={() => { if (route) router.push(route) }}
                style={[styles.personRow, { borderBottomColor: theme.colors.border }]}
              >
                <Avatar uid={item.uid} uri={item.avatarUrl} label={displayName} size={44} />
                <View style={styles.personText}>
                  <Text numberOfLines={1} style={[styles.personName, { color: theme.colors.text }]}>{displayName}</Text>
                  <Text style={[styles.personUid, { color: theme.colors.textMuted }]}>UID {formatPublicUid(item.uid)}</Text>
                </View>
                <SymbolView name={NEXT_ICON} tintColor={theme.colors.textMuted} size={16} />
              </Pressable>
            )
          }}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: theme.spacing.xl }}
        />
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { minHeight: 62, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitleBlock: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  ownerName: { marginTop: 2, fontSize: 11 },
  loading: { flex: 1, gap: 12, alignItems: 'center', justifyContent: 'center' },
  personRow: { minHeight: 68, marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  personText: { flex: 1, gap: 4 },
  personName: { fontSize: 15, fontWeight: '600' },
  personUid: { fontSize: 12 },
  footer: { paddingVertical: 16 },
  inlineError: { textAlign: 'center', padding: 16 },
})
