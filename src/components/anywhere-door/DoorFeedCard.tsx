import { useEffect, useRef, useState } from 'react'
import { Alert, Image, Pressable, Share, Text, TextInput, View } from 'react-native'
import { Avatar } from '@/src/components/Avatar'
import { env } from '@/src/config/env'
import { useAppTheme } from '@/src/theme'
import { doorLink, doorMediaUrl, type DoorDetail, type DoorPost } from '@/src/lib/anywhere-door'
import { doorTimestamp } from '@/src/lib/door-playback-policy'
import type { AnywhereDoorStore } from '@/src/lib/anywhere-door-store'
import { DoorMedia } from './DoorMedia'
import { DoorIcon, type DoorIconName } from './DoorIcons'
import { DoorInlineComments } from './DoorInlineComments'

export function DoorHeader({ post }: { post: DoorPost }) {
  // The configured mreasonchan image is the known blue placeholder. The owner
  // chose the existing themed default until an authorized real photo is ready.
  const { colors } = useAppTheme(), original = post.authorUsername.toLowerCase() === 'mreasonchan' ? null : doorMediaUrl(post.authorAvatarUrl, env.apiBaseUrl)
  const variant = original?.replace(/\/source\.[a-z0-9]+(?=\?|$)/i, '/avatar-md.webp'), [failed, setFailed] = useState(0)
  useEffect(() => setFailed(0), [original])
  const uri = failed === 0 ? variant : failed === 1 ? original : null
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 }}>{uri ? <Image accessibilityLabel={post.authorUsername + '头像'} source={{ uri }} onError={() => setFailed(n => n + 1)} style={{ width: 38, height: 38, borderRadius: 19 }} /> : <Avatar label={post.authorUsername} size={38} />}<View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: '700' }}>{post.authorUsername}</Text><Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 3 }}>{doorTimestamp(post.publishedAt)}</Text></View></View>
}
export function DoorPostActions({ post, busy, onLike, onComment }: { post: DoorPost; busy: boolean; onLike: () => void; onComment: () => void }) {
  const { colors } = useAppTheme()
  const icon = (name: DoorIconName, label: string, onPress: () => void, count?: number, disabled = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={name === 'heart' ? { selected: post.viewerLiked, disabled } : { disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 12, paddingHorizontal: 10, minHeight: 48, transform: [{ scale: pressed ? 0.94 : 1 }] })}><DoorIcon name={name} color={name === 'heart' && post.viewerLiked ? '#ed294b' : colors.text} filled={name === 'heart' && post.viewerLiked} />{count !== undefined ? <Text style={{ color: colors.text, fontSize: 14 }}>{count}</Text> : null}</Pressable>
  return <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>{icon('heart', post.viewerLiked ? '取消点赞' : '点赞', onLike, post.likeCount, busy)}{icon('comment', '评论', onComment, post.commentCount)}{icon('share', '分享', () => { void Share.share({ title: '随意门 · ' + post.authorUsername, message: (post.caption?.slice(0,120) || '私家E院随意门') + '\n' + doorLink(post.id) }).catch(() => Alert.alert('分享暂不可用')) })}</View>
}
export function DoorFeedCard({ item, detail, store, busy, errors, visible, preload }: { item: DoorPost; detail?: DoorDetail; store: AnywhereDoorStore; busy: Record<string, boolean>; errors: Record<string, string>; visible: boolean; preload: boolean }) {
  const { colors } = useAppTheme(), [expanded, setExpanded] = useState(false), input = useRef<TextInput>(null)
  useEffect(() => setExpanded(false), [store, item.id])
  const post = detail || item
  const expand = (value: boolean) => { setExpanded(value); if (value && !detail) void store.detail(item.id) }
  const comments = detail || { ...item, comments: item.commentsPreview || [], commentsNextCursor: item.commentsPreviewNextCursor || null }
  return <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border, marginBottom: 10 }}>
    <DoorHeader post={post} /><DoorMedia key={item.id} media={post.media} visible={visible} preload={preload} />
    <DoorPostActions post={post} busy={Boolean(busy['write:' + item.id])} onLike={() => void store.like(item.id)} onComment={() => { expand(true); input.current?.focus() }} />
    {errors['like:' + item.id] ? <Pressable accessibilityRole="button" accessibilityLabel="重试点赞" onPress={() => void store.like(item.id)} style={{ paddingHorizontal: 14 }}><Text style={{ color: colors.danger }}>{errors['like:' + item.id]} · 重试</Text></Pressable> : null}
    {post.caption ? <Text selectable style={{ color: colors.text, paddingHorizontal: 14, paddingBottom: 10, lineHeight: 23 }}>{post.caption}</Text> : null}
    <DoorInlineComments post={comments} store={store} busy={busy} errors={errors} inputRef={input} focusInput={() => input.current?.focus()} expanded={expanded} setExpanded={expand} />
    {errors['detail:' + item.id] ? <Pressable accessibilityRole="button" accessibilityLabel="重试评论加载" onPress={() => void store.detail(item.id)} style={{ padding: 14 }}><Text style={{ color: colors.danger }}>{errors['detail:' + item.id]} · 重试</Text></Pressable> : null}
  </View>
}
