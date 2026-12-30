import { useEffect, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View } from 'react-native'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { profileApi, type ProfilePostCollection } from '@/src/api/profile'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'

type Props = {
  visible: boolean
  postId: string
  onClose: () => void
}

export function PostCollectionActions({ visible, postId, onClose }: Props) {
  const theme = useAppTheme()
  const { user } = useAuth()
  const uid = typeof user?.uid === 'number' ? user.uid : null
  const [groups, setGroups] = useState<ProfilePostCollection[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!visible || uid === null) return
    let active = true
    setLoading(true)
    setError(null)
    setCreating(false)
    setName('')
    void profileApi.postCollections(uid).then((response) => {
      if (active) setGroups(response.items)
    }).catch((cause: unknown) => {
      if (active) setError(getUserFacingErrorMessage(cause, '合集暂时无法加载，请重试。'))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [uid, visible])

  const addToGroup = async (groupId: string) => {
    if (saving || uid === null) return
    const generation = apiClient.getSessionGeneration()
    setSaving(true)
    setError(null)
    try {
      await profileApi.addPostToCollection(groupId, postId)
      if(generation !== apiClient.getSessionGeneration()) return
      onClose()
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '暂时无法加入合集，请重试。'))
    } finally {
      setSaving(false)
    }
  }

  const createAndAdd = async () => {
    const trimmed = name.trim()
    if (uid === null || !trimmed || saving) return
    const generation = apiClient.getSessionGeneration()
    setSaving(true)
    setError(null)
    try {
      const response = await profileApi.createPostCollection(trimmed)
      if(generation !== apiClient.getSessionGeneration()) return
      await profileApi.addPostToCollection(response.group.id, postId)
      if(generation !== apiClient.getSessionGeneration()) return
      onClose()
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '暂时无法创建合集，请重试。'))
    } finally {
      setSaving(false)
    }
  }

  const title = '加入合集'
  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <Pressable accessibilityRole="button" accessibilityLabel="关闭合集选择" onPress={onClose} style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: 'rgba(0,0,0,0.16)' }}>
        <Pressable onPress={(event) => event.stopPropagation()} style={{ maxHeight: '75%', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }}>
          <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: '700', marginBottom: 10 }}>{title}</Text>
          {loading ? <View style={{ minHeight: 64, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>正在读取合集</Text></View> : null}
          {!loading && error ? <Text style={{ color: theme.colors.danger, paddingVertical: 10 }}>{error}</Text> : null}
          {!loading && !error && groups.length === 0 && !creating ? <Text style={{ color: theme.colors.textMuted, paddingVertical: 10 }}>还没有合集</Text> : null}
          {!loading && !error ? groups.map((group) => (
            <Pressable key={group.id} accessibilityRole="button" accessibilityLabel={`加入${group.name}`} disabled={saving} onPress={() => void addToGroup(group.id)} style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 0.5, borderBottomColor: theme.colors.border }}>
              <Text numberOfLines={1} style={{ flex: 1, color: theme.colors.text, fontSize: 14 }}>{group.name}</Text>
              <Text style={{ color: theme.colors.textMuted, fontSize: 11, marginLeft: 12 }}>{group.itemCount} 篇</Text>
            </Pressable>
          )) : null}
          {creating ? <TextInput accessibilityLabel="新合集名称" autoFocus maxLength={60} onChangeText={setName} onSubmitEditing={() => void createAndAdd()} placeholder="输入合集名称" placeholderTextColor={theme.colors.textMuted} returnKeyType="done" style={{ minHeight: 46, color: theme.colors.text, borderBottomWidth: 1, borderBottomColor: theme.colors.border }} value={name} /> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => setCreating((value) => !value)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}><Text style={{ color: theme.colors.accent, fontSize: 13 }}>{creating ? '返回列表' : '＋ 新建'}</Text></Pressable>
            {creating ? <Pressable accessibilityRole="button" accessibilityLabel="创建合集并加入帖子" disabled={!name.trim() || saving} onPress={() => void createAndAdd()} style={{ minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' }}>{saving ? <ActivityIndicator color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent, fontWeight: '700' }}>创建并加入</Text>}</Pressable> : <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: theme.colors.textMuted }}>完成</Text></Pressable>}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
