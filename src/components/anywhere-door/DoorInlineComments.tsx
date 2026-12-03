import { useEffect, useState, type RefObject } from 'react'
import { Alert, Pressable, Text, TextInput, View } from 'react-native'
import { useAppTheme } from '@/src/theme'
import { doorCommentLength, doorCommentLengthIsExact, type DoorComment, type DoorDetail, type DoorReply } from '@/src/lib/anywhere-door'
import type { AnywhereDoorStore } from '@/src/lib/anywhere-door-store'

export function DoorInlineComments({ post, store, busy, errors, inputRef, focusInput, expanded, setExpanded }: { post: DoorDetail; store: AnywhereDoorStore; busy: Record<string, boolean>; errors: Record<string, string>; inputRef: RefObject<TextInput | null>; focusInput: () => void; expanded: boolean; setExpanded: (value: boolean) => void }) {
  const { colors } = useAppTheme(), [content, setContent] = useState(''), [replyTo, setReplyTo] = useState<DoorComment | null>(null)
  useEffect(() => { setContent(''); setReplyTo(null) }, [store, post.id])
  const action = (label: string, onPress: () => void, disabled = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={{ paddingVertical: 10, paddingRight: 16, opacity: disabled ? 0.4 : 1 }}><Text style={{ color: colors.textMuted, fontSize: 13 }}>{label}</Text></Pressable>
  const line = (comment: DoorReply, root?: DoorComment) => <View key={comment.id} style={{ paddingVertical: 5 }}>
    <Text style={{ color: colors.text, lineHeight: 21 }}><Text style={{ fontWeight: '700' }}>{comment.author.nickname} </Text>{comment.content}</Text>
    {expanded ? <View style={{ flexDirection: 'row' }}>{!root ? action('回复', () => { setReplyTo(comment as DoorComment); focusInput() }) : null}{comment.canDelete ? action('删除', () => Alert.alert('删除评论', '确认删除这条评论？', [{ text: '取消' }, { text: '删除', style: 'destructive', onPress: () => void store.remove(post.id, comment.id) }]), busy['write:' + post.id]) : null}</View> : null}
  </View>
  const count = doorCommentLength(content), send = () => { if (content.trim() && (!doorCommentLengthIsExact() || count <= 300)) void store.submit(post.id, content.trim(), replyTo?.id, () => { setContent(''); setReplyTo(null) }) }
  return <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
    {(expanded ? post.comments : post.comments.slice(0, 3)).map(c => <View key={c.id}>{line(c)}{expanded ? <View style={{ paddingLeft: 16 }}>{c.replies.map(r => line(r, c))}{c.replyCount > c.replies.length || c.repliesNextCursor ? action('查看更多回复（' + c.replyCount + '）', () => void store.comments(post.id, c.id), busy['comments:' + c.id]) : null}{errors['comments:' + c.id] ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{errors['comments:' + c.id]}</Text> : null}</View> : null}</View>)}
    {!expanded && post.commentCount > 3 ? action('查看全部 ' + post.commentCount + ' 条评论', () => setExpanded(true)) : null}
    {!expanded && post.commentCount > 0 && post.commentCount <= 3 ? action('回复评论', () => setExpanded(true)) : null}
    {expanded && post.commentsNextCursor ? action(busy['comments:' + post.id] ? '加载中…' : '加载更多评论', () => void store.comments(post.id), busy['comments:' + post.id]) : null}
    {expanded ? action('收起评论', () => setExpanded(false)) : null}
    {replyTo ? <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: colors.textMuted }}>回复 {replyTo.author.nickname}</Text>{action('取消回复', () => setReplyTo(null))}</View> : null}
    <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: colors.border, paddingTop: 8, gap: 10 }}>
      <TextInput ref={inputRef} accessibilityLabel="评论正文" value={content} onChangeText={setContent} placeholder="添加评论…" placeholderTextColor={colors.textMuted} multiline style={{ flex: 1, color: colors.text, minHeight: 44, maxHeight: 110, paddingVertical: 10 }} />
      {action(busy['submit:' + post.id] ? '发送中…' : '发布', send, !content.trim() || (doorCommentLengthIsExact() && count > 300) || busy['write:' + post.id])}
    </View>
    {doorCommentLengthIsExact() && count > 300 ? <Text style={{ color: colors.danger }}>{count} / 300</Text> : null}
    {[errors['submit:' + post.id], errors['comments:' + post.id], ...post.comments.flatMap(c => [errors['delete:' + c.id], ...c.replies.map(r => errors['delete:' + r.id])])].filter(Boolean).map((e,i) => <Text key={i} accessibilityRole="alert" style={{ color: colors.danger }}>{e}</Text>)}
    {errors['submit:' + post.id] && content.trim() ? action('重试发送', send, busy['write:' + post.id]) : null}
    {errors['comments:' + post.id] ? action('重试评论加载', () => void store.comments(post.id)) : null}
  </View>
}
