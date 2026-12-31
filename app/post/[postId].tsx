import {acquireNativePopupBlocker} from '@/src/lib/native-popup-priority'
import { useCallback, useEffect, useMemo, useRef, useState , useLayoutEffect} from 'react'
import { File } from 'expo-file-system'
import * as ImagePicker from 'expo-image-picker'
import { randomUUID } from 'expo-crypto'
import { phase4Api } from '@/src/api/phase4'
import { resolveImageFilename, resolveImageMimeType } from '@/src/lib/image-upload'
import { commentMediaUrl } from '@/src/lib/comment-media'
import {VoiceCommentRecorder,discardVoiceDraft,type VoiceDraft} from '@/src/components/VoiceCommentRecorder'
import {VoiceCommentPlayer,VoicePlaybackProvider} from '@/src/components/VoiceCommentPlayer'
import {voiceCommentApi,type VoicePermission} from '@/src/api/voice-comments'
import { ActivityIndicator, Alert, FlatList, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import Svg, { Path } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError, getUserFacingErrorMessage, apiClient } from '@/src/api/client'
import { activitiesApi } from '@/src/api/activities'
import { postsApi } from '@/src/api/posts'
import { profileApi } from '@/src/api/profile'
import { repliesApi, type ReplySort, type TopicReviewFilter } from '@/src/api/replies'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { CommentContent } from '@/src/components/CommentContent'
import { DetailActionItem } from '@/src/components/DetailActionItem'
import { shareGlobalTarget } from '@/src/lib/global-share-native'
import { CommentStickerPicker } from '@/src/components/CommentStickerPicker'
import type { StickerPreview } from '@/src/api/stickers'
import { DETAIL_ACTION_ICON_SIZE } from '@/src/lib/detail-action-layout'
import { PostLikeButton } from '@/src/components/PostLikeButton'
import { PostCollectionActions } from '@/src/components/PostCollectionActions'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { LiveMedia, stopLiveMedia } from '@/src/components/LiveMedia'
import { PostMediaViewer } from '@/src/components/PostMediaViewer'
import { RichTextRenderer } from '@/src/components/RichTextRenderer'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { clearReplyDraft, getReplyDraft, setReplyDraft } from '@/src/lib/reply-drafts'
import { confirmPostLikeSnapshot, PostLikeMutationGuard, publishPostLikeSnapshot, subscribePostLikeSnapshots, togglePostLikeSnapshot } from '@/src/lib/post-like-state'
import { profileRouteForUid } from '@/src/lib/user-identity'
import { navigateToPostAuthorProfile } from '@/src/lib/post-author-navigation'
import { publishPostDeleted, publishPostMutation, subscribePostMutations } from '@/src/lib/post-mutation-events'
import { canDeleteReplyAction, postActionVisibility } from '@/src/lib/post-action-policy'
import { firstPostImageCandidates, isShareablePublishedPost } from '@/src/lib/global-share'
import { publicAuthorUidFromRoute } from '@/src/lib/post-detail-navigation'
import { findPostReplyRootIndex,postReplyFocusOffset,safePostReplyFocus } from '@/src/lib/post-notification-focus'
import { postLikeErrorMessage } from '@/src/lib/post-like-error'
import { richTextImageSources } from '@/src/lib/rich-content-editor'
import type { PostDetail, PostReply } from '@/src/types/post'
import { useAppTheme } from '@/src/theme'

type CommentAttachment={id:string;owner:string;uri:string;name:string;state:'uploading'|'ready'|'failed';url?:string}
const DETAIL_SEND_PATH = 'M22 2 9 15m13-13-7 20-6-7-7-6 20-7Z'
const DETAIL_STAR_PATH = 'M12 2.75 14.9 8.6l6.45.94-4.68 4.56 1.1 6.43L12 17.5l-5.77 3.03 1.1-6.43-4.68-4.56 6.45-.94L12 2.75Z'
const DETAIL_COMMENT_PATH = 'M20.25 11.5a7.75 7.75 0 0 1-7.75 7.75H6l-3.25 2v-6A7.75 7.75 0 1 1 20.25 11.5Z'

function authorAvatar(post: PostDetail) {
  return post.author.avatarUrl || post.author.profile?.avatarUrl || post.author.Profile?.avatarUrl || null
}

function updateReplyTree(replies: PostReply[], id: string, updater: (reply: PostReply) => PostReply): PostReply[] {
  return replies.map((reply) => reply.id === id
    ? updater(reply)
    : { ...reply, replies: reply.replies ? updateReplyTree(reply.replies, id, updater) : reply.replies })
}

function removeReplyTree(replies: PostReply[], id: string): PostReply[] {
  return replies.filter((reply) => reply.id !== id).map((reply) => ({ ...reply, replies: reply.replies ? removeReplyTree(reply.replies, id) : reply.replies }))
}

function replyTreeContains(reply: PostReply, id: string): boolean {
  return reply.id === id || Boolean(reply.replies?.some((child) => replyTreeContains(child, id)))
}

function postRequestErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.status === 401) return '请求暂时无法完成，请稍后重试。'
  return getUserFacingErrorMessage(error, fallback)
}

function CommentRow({ reply, onReply, onLike, onDelete, currentUserId, canManageReplies, deletingReplyId, canReviewTopicActivity, reviewing, onReview, focusedId, onFocusNode, onFocusLayout }: { reply: PostReply; onReply: (reply: PostReply) => void; onLike: (reply: PostReply) => void; onDelete: (reply: PostReply) => void; currentUserId?: string; canManageReplies: boolean; deletingReplyId: string | null; canReviewTopicActivity: boolean; reviewing: boolean; onReview: (reply: PostReply, status: 'APPROVED' | 'REJECTED') => void; focusedId?: string; onFocusNode?: (node: View|null)=>void; onFocusLayout?:()=>void }) {
  const theme = useAppTheme()
  const router = useRouter()
  return (
    <View
      ref={reply.id===focusedId?onFocusNode:undefined}
      collapsable={reply.id!==focusedId}
      onLayout={reply.id===focusedId?onFocusLayout:undefined}
      testID={reply.id===focusedId?'post-notification-focus-target':undefined}
      style={[styles.comment, { borderColor: theme.colors.border },reply.id===focusedId&&{backgroundColor:theme.colors.accentSoft,borderLeftWidth:3,borderLeftColor:theme.colors.accent}]}
    >
      <View style={styles.commentHead}>
        <Pressable disabled={!reply.author.uid} onPress={() => { const route = profileRouteForUid(reply.author.uid); if (route) router.push(route) }} style={styles.commentIdentity}><Avatar uid={reply.author.uid} label={reply.author.nickname} size={32} uri={reply.author.avatarUrl} /><View style={styles.commentAuthor}><Text numberOfLines={1} style={[styles.commentName, { color: theme.colors.text }]}>{reply.author.nickname}</Text></View></Pressable>
        {reply.isPinned ? <Text style={[styles.pinned, { color: theme.colors.accent }]}>置顶</Text> : null}
      </View>
      <CommentContent key={currentUserId || 'guest'} content={reply.content} stickerUrl={reply.stickerUrl} />
      {reply.voice?<VoiceCommentPlayer voice={reply.voice} canReport={reply.author.id!==currentUserId}/>:null}
      <View style={styles.commentFooter}>
        <Text numberOfLines={1} style={[styles.commentTime, { color: theme.colors.textMuted }]}>{formatServerDate(reply.createdAt)}</Text>
        <View style={styles.commentActions}>
        <Pressable onPress={() => onLike(reply)} style={styles.commentLike} accessibilityRole="button" accessibilityState={{ selected: Boolean(reply.liked) }}>
          <Svg width={16} height={16} viewBox="0 0 24 24" accessible={false}><Path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z" fill={reply.liked ? theme.colors.accent : 'none'} stroke={reply.liked ? theme.colors.accent : theme.colors.textMuted} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg>
          <Text style={[styles.actionText, { color: theme.colors.textMuted }]}>{reply.likeCount || 0}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.commentAction} onPress={() => onReply(reply)}><Text style={[styles.actionText, { color: theme.colors.textMuted }]}>回复</Text></Pressable>
        {(reply.canDelete || canDeleteReplyAction(reply.author.id, currentUserId, canManageReplies)) ? <Pressable accessibilityRole="button" style={styles.commentAction} disabled={deletingReplyId === reply.id} onPress={() => onDelete(reply)}><Text style={[styles.actionText, { color: theme.colors.danger }]}>{deletingReplyId === reply.id ? '删除中…' : '删除'}</Text></Pressable> : null}
        </View>
      </View>
      {reply.topicActivitySubmission ? <View style={styles.topicReviewRow}>
        <Text style={[styles.topicReviewStatus, { color: reply.topicActivitySubmission.status === 'APPROVED' ? theme.colors.success : reply.topicActivitySubmission.status === 'REJECTED' ? theme.colors.danger : theme.colors.textMuted }]}>{reply.topicActivitySubmission.status === 'APPROVED' ? '已通过' : reply.topicActivitySubmission.status === 'REJECTED' ? '未通过' : reply.topicActivitySubmission.status === 'WITHDRAWN' ? '已撤回' : '待审核'}</Text>
        {canReviewTopicActivity && reply.topicActivitySubmission.status === 'PENDING' ? <>
          {reply.topicActivitySubmission.alreadyCounted ? <Text style={[styles.topicReviewHint, { color: theme.colors.textMuted }]}>已计入本活动</Text> : null}
          <Pressable disabled={reviewing} accessibilityRole="button" onPress={() => onReview(reply, 'APPROVED')}><Text style={[styles.topicReviewAction, { color: theme.colors.success }]}>{reviewing ? '处理中…' : '通过'}</Text></Pressable>
          <Pressable disabled={reviewing} accessibilityRole="button" onPress={() => onReview(reply, 'REJECTED')}><Text style={[styles.topicReviewAction, { color: theme.colors.danger }]}>拒绝</Text></Pressable>
        </> : null}
        {reply.topicActivitySubmission.status === 'REJECTED' && reply.topicActivitySubmission.rejectReason ? <Text style={[styles.topicReviewHint, { color: theme.colors.danger }]}>原因：{reply.topicActivitySubmission.rejectReason}</Text> : null}
      </View> : null}
      {reply.replies?.length ? <View style={[styles.children, { borderLeftColor: theme.colors.border }]}>{reply.replies.map((child) => <CommentRow key={child.id} reply={child} onReply={onReply} onLike={onLike} onDelete={onDelete} currentUserId={currentUserId} canManageReplies={canManageReplies} deletingReplyId={deletingReplyId} canReviewTopicActivity={canReviewTopicActivity} reviewing={reviewing} onReview={onReview} focusedId={focusedId} onFocusNode={onFocusNode} onFocusLayout={onFocusLayout} />)}</View> : null}
    </View>
  )
}

function MenuAction({ label, onPress, destructive = false, disabled = false }: { label: string; onPress: () => void; destructive?: boolean; disabled?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.menuAction, { opacity: disabled ? 0.5 : 1 }]}><Text style={{ color: destructive ? theme.colors.danger : theme.colors.text, fontSize: 14, fontWeight: destructive ? '600' : '500' }}>{label}</Text></Pressable>
}

export default function PostDetailScreen() {
  const theme = useAppTheme()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { postId, authorUid: authorUidParam,focus:focusParam,comments:commentsParam } = useLocalSearchParams<{ postId: string; authorUid?: string | string[]; focus?:string; comments?:string }>()
  const focusId=safePostReplyFocus(focusParam)
  const { status, authReady, user, sessionGeneration } = useAuth()
  const [post, setPost] = useState<PostDetail | null>(null)
  const [replies, setReplies] = useState<PostReply[]>([])
  const [pinned, setPinned] = useState<PostReply | null>(null)
  const [replyPage, setReplyPage] = useState(1)
  const [replyStartPage,setReplyStartPage]=useState(1)
  const [focusState,setFocusState]=useState<'idle'|'seeking'|'found'|'unavailable'|'failed'>('idle')
  const [focusNotice,setFocusNotice]=useState('')
  const [replyHasMore, setReplyHasMore] = useState(false)
  const [replySort, setReplySort] = useState<ReplySort>('floor')
  const [topicReviewFilter, setTopicReviewFilter] = useState<TopicReviewFilter>('ALL')
  const [canReviewTopicActivity, setCanReviewTopicActivity] = useState(false)
  const [reviewingSubmissionId, setReviewingSubmissionId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingReplies, setLoadingReplies] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [sending, setSending] = useState(false)
  const [liking, setLiking] = useState(false)
  const [favoriting, setFavoriting] = useState(false)
  const [postMenuVisible, setPostMenuVisible] = useState(false)
  const [managementBusy, setManagementBusy] = useState(false)
  const [deletingReplyId, setDeletingReplyId] = useState<string | null>(null)
  const [collectionActionsVisible, setCollectionActionsVisible] = useState(false)
  const voiceOwner=(user?.id??'')+':'+sessionGeneration+':'+postId
  const [content, setContent] = useState(() => getReplyDraft(voiceOwner))
  const [stickerChoice, setStickerChoice] = useState<{ owner: string; sticker: StickerPreview } | null>(null)
  const selectedSticker = stickerChoice?.owner === voiceOwner ? stickerChoice.sticker : null
  const [commentImages,setCommentImages]=useState<CommentAttachment[]>([])
  const images=commentImages.filter(item=>item.owner===voiceOwner)
  const imagesRef=useRef(new Set<string>()),imagePickerLock=useRef<string|null>(null),commentMounted=useRef(true)
  useEffect(()=>{commentMounted.current=true;return()=>{commentMounted.current=false;imagesRef.current.clear()}},[])
  const imagesBlocked=images.some(item=>item.state!=='ready')
  const [pickerMode, setPickerMode] = useState<'emoji' | 'stickers' | null>(null)
  const commentSelection = useRef<{ start: number; end: number } | null>(null)
  const [composerExpanded, setComposerExpanded] = useState(false)
  const [voicePermission,setVoicePermission]=useState<VoicePermission|null>(null),[voiceOpen,setVoiceOpen]=useState(false),[voiceDraft,setVoiceDraft]=useState<VoiceDraft|null>(null)
  const [voiceRecordingBusy,setVoiceRecordingBusy]=useState(false)
  const voiceOwnerRef=useRef(voiceOwner),voiceDraftRef=useRef<VoiceDraft|null>(null),voiceSendLock=useRef<string|null>(null)
  useLayoutEffect(() => {
    if (voiceOwnerRef.current !== voiceOwner) {
      voiceOwnerRef.current = voiceOwner
      setPost(null); setReplies([]); setPinned(null); setLoading(true)
      setContent(getReplyDraft(voiceOwner)); setStickerChoice(null); setCommentImages([]);imagesRef.current.clear();imagePickerLock.current=null;setPickerMode(null); setReplyingTo(null)
      setPostMenuVisible(false); setCollectionActionsVisible(false); setComposerExpanded(false); setManagementBusy(false); setSending(false)
      commentSelection.current = null
      voiceSendLock.current = null
    }
  }, [voiceOwner])
  const updateVoiceDraft=useCallback((next:VoiceDraft|null)=>{voiceDraftRef.current=next;setVoiceDraft(next)},[])
  useEffect(()=>{
    let active=true;setVoicePermission(null);setVoiceOpen(false);discardVoiceDraft(voiceDraftRef.current);updateVoiceDraft(null)
    if(status==='authenticated')void voiceCommentApi.permission().then(p=>{if(active)setVoicePermission(p?.enabled?p:null)}).catch(()=>{})
    return()=>{active=false;discardVoiceDraft(voiceDraftRef.current);voiceDraftRef.current=null}
  },[voiceOwner,status,updateVoiceDraft])
  const [replyingTo, setReplyingTo] = useState<PostReply | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const reminderBlocked=Boolean(composerExpanded||content.trim()||sending||replyingTo||viewerIndex!==null||postMenuVisible||managementBusy||collectionActionsVisible||deletingReplyId||reviewingSubmissionId||voiceOpen||voiceDraft||voiceRecordingBusy||selectedSticker||images.length||pickerMode)
  useFocusEffect(useCallback(()=>reminderBlocked?acquireNativePopupBlocker():undefined,[reminderBlocked]))
  const postLikeGuard = useRef(new PostLikeMutationGuard())
  const favoriteMutationLock = useRef(false)
  const repliesListRef = useRef<FlatList<PostReply>>(null)
  const commentsAnchorY = useRef(0)
  const focusOwner=voiceOwner+':'+(focusId||commentsParam||'')
  const requestedFocus=useRef<string|null>(null),replyRequest=useRef(0),postRequest=useRef(0)
  const viewportRef=useRef<View>(null),targetNode=useRef<View|null>(null),offsetY=useRef(0),contentHeight=useRef(0)
  const focusTask=useRef<{index:number;owner:string;attempts:number}|null>(null),focusTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const focusOwnerRef=useRef(focusOwner),commentsOpened=useRef<string|null>(null)
  useLayoutEffect(()=>{
    focusOwnerRef.current=focusOwner
    return ()=>{focusOwnerRef.current='';focusTask.current=null;if(focusTimer.current)clearTimeout(focusTimer.current);focusTimer.current=null;replyRequest.current++;postRequest.current++}
  },[focusOwner])

  const cancelFocus=useCallback(()=>{
    focusTask.current=null
    if(focusTimer.current)clearTimeout(focusTimer.current)
    focusTimer.current=null
  },[])

  const attemptFocus:()=>void=useCallback(function tryFocus(){
    const task=focusTask.current
    if(!task||task.owner!==focusOwnerRef.current)return
    if(task.attempts++>=15){cancelFocus();setFocusNotice('已找到通知评论，请查看标亮处，或点击重新定位。');return}
    if(focusTimer.current)clearTimeout(focusTimer.current)
    const retry=()=>{if(focusTask.current===task)focusTimer.current=setTimeout(tryFocus,100)}
    const node=targetNode.current,viewport=viewportRef.current
    if(!node||!viewport){
      repliesListRef.current?.scrollToIndex({index:task.index,animated:false,viewPosition:0})
      retry();return
    }
    viewport.measureInWindow((_x,viewportY,_w,viewportHeight)=>{
      node.measureInWindow((_a,targetY,_b,targetHeight)=>{
        if(focusTask.current!==task||task.owner!==focusOwnerRef.current)return
        const desired=postReplyFocusOffset({scroll:offsetY.current,viewportY,viewportHeight,targetY,targetHeight,contentHeight:contentHeight.current})
        if(desired===null){retry();return}
        if(Math.abs(desired-offsetY.current)<3&&targetY>=viewportY-3&&targetY<viewportY+viewportHeight-10){cancelFocus();setFocusNotice('');return}
        repliesListRef.current?.scrollToOffset({offset:desired,animated:false})
        retry()
      })
    })
  },[cancelFocus])

  const attachFocusNode=useCallback((node:View|null)=>{targetNode.current=node;if(node&&focusTask.current){if(focusTimer.current)clearTimeout(focusTimer.current);focusTimer.current=setTimeout(attemptFocus,60)}},[attemptFocus])
  const focusLaidOut=useCallback(()=>{if(focusTask.current){if(focusTimer.current)clearTimeout(focusTimer.current);focusTimer.current=setTimeout(attemptFocus,60)}},[attemptFocus])

  const loadReplies = useCallback(async (nextPage: number, replace: boolean, sort = replySort, requested?:string, prepend=false) => {
    if (!postId) return
    const sequence=++replyRequest.current,owner=focusOwner,apiGeneration=apiClient.getSessionGeneration()
    const current=()=>sequence===replyRequest.current&&focusOwnerRef.current===owner&&apiGeneration===apiClient.getSessionGeneration()
    if(requested){cancelFocus();setFocusState('seeking');setFocusNotice('')}
    setLoadingReplies(true)
    try {
      const response = await repliesApi.list(postId, { page: nextPage, sort, direction: sort === 'latest' ? 'desc' : 'asc', pageSize: 20, topicStatus: topicReviewFilter, ...(requested ? {focus:requested}: {}) })
      if(!current())return
      setPinned(previous=>!replace&&previous&&response.pinned?.id===previous.id&&focusId&&replyTreeContains(previous,focusId)?previous:response.pinned)
      setReplies(existing => {
        if(replace)return response.replies
        const next=response.replies.filter(item=>!existing.some(prior=>prior.id===item.id))
        return prepend?[...next,...existing]:[...existing,...next]
      })
      setCanReviewTopicActivity(Boolean(response.topicActivity?.canReview))
      if(replace||prepend)setReplyStartPage(response.page)
      if(!prepend){setReplyPage(response.page);setReplyHasMore(response.hasMore)}
      if(requested){
        const roots=response.pinned?[response.pinned,...response.replies]:response.replies
        const rootIndex=findPostReplyRootIndex(roots,requested)
        setFocusState(rootIndex>=0&&response.focus?.status==='found'&&response.focus.id===requested&&roots[rootIndex]?.id===response.focus.rootId?'found':response.focus?.status==='unavailable'?'unavailable':'failed')
      }
    } catch (error) {
      if(!current())return
      setErrorMessage(postRequestErrorMessage(error, '评论暂时无法加载'))
      if(requested)setFocusState('failed')
    } finally {
      if(current())setLoadingReplies(false)
    }
  }, [cancelFocus, focusId, focusOwner, postId, replySort, topicReviewFilter])

  const load = useCallback(async (refresh = false) => {
    if (!postId) return
    const sequence=++postRequest.current,owner=focusOwner,apiGeneration=apiClient.getSessionGeneration()
    const current=()=>sequence===postRequest.current&&focusOwnerRef.current===owner&&apiGeneration===apiClient.getSessionGeneration()
    const requested=focusId&&requestedFocus.current!==focusOwner?focusId:undefined
    if(requested)requestedFocus.current=focusOwner
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    setNotFound(false)
    try {
      const [postResponse] = await Promise.all([postsApi.get(postId), loadReplies(1,true,replySort,requested)])
      if(!current())return
      setPost(postResponse.post)
      if (postResponse.post.browsePermit) {
        void profileApi.recordView('POST', postResponse.post.id, postResponse.post.browsePermit).catch(() => undefined)
      }
    } catch (error) {
      if(!current())return
      if(requested)requestedFocus.current=null
      if (error instanceof ApiError && error.status === 404) setNotFound(true)
      else setErrorMessage(postRequestErrorMessage(error, '帖子暂时无法加载'))
    } finally {
      if(current()){setLoading(false);setRefreshing(false)}
    }
  }, [focusId,focusOwner,loadReplies,postId,replySort])

  useEffect(() => {
    if (status === 'authenticated') void load()
  }, [load, status])

  useEffect(() => subscribePostLikeSnapshots((changedPostId, snapshot) => {
    if (changedPostId === postId) setPost((current) => current ? { ...current, ...snapshot } : current)
  }), [postId])

  useEffect(() => subscribePostMutations((event) => {
    if (event.type !== 'updated' || event.postId !== postId) return
    setPost((current) => current ? { ...current, ...event.patch } : current)
    if (event.patch.title !== undefined || event.patch.content !== undefined) void load(true)
  }), [load, postId])

  const commentRows = useMemo(() => pinned ? [pinned, ...replies] : replies, [pinned, replies])
  const focusRootIndex=focusId?findPostReplyRootIndex(commentRows,focusId):-1
  const focusedOnce=useRef<string|null>(null)
  const beginFocus=useCallback(()=>{
    if(focusRootIndex<0)return
    cancelFocus()
    focusTask.current={index:focusRootIndex,owner:focusOwner,attempts:0}
    focusTimer.current=setTimeout(attemptFocus,100)
  },[attemptFocus,cancelFocus,focusOwner,focusRootIndex])
  useEffect(()=>{
    if(loading||focusState!=='found'||focusRootIndex<0||focusedOnce.current===focusOwner)return
    focusedOnce.current=focusOwner;beginFocus()
  },[beginFocus,focusOwner,focusRootIndex,focusState,loading])
  const retryFocus=()=>{
    if(focusId){focusedOnce.current=null;void loadReplies(1,true,replySort,focusId)}
  }
  const showCommentsFromNotice=()=> {
    if((commentsParam==='1'||focusState==='unavailable'||focusState==='failed')&&commentsOpened.current!==focusOwner){
      commentsOpened.current=focusOwner
      requestAnimationFrame(()=>repliesListRef.current?.scrollToOffset({offset:Math.max(0,commentsAnchorY.current),animated:false}))
    }
  }
  const postActions = post ? postActionVisibility({ viewerId: user?.id, authorId: post.author.id, canEdit: post.canEdit, canManagePosts: post.canManagePosts }) : null
  const authorPublicUid = post?.author.uid ?? publicAuthorUidFromRoute(authorUidParam)
  const authorProfileRoute = profileRouteForUid(authorPublicUid)
  const openPostAuthorProfile = useCallback(() => {
    if (!authorPublicUid || !authorProfileRoute) return
    navigateToPostAuthorProfile(authorPublicUid, (route) => router.push(route))
  }, [authorProfileRoute, authorPublicUid, router])

  const togglePostLike = async () => {
    if (!authReady || status !== 'authenticated' || !user || !post || !postLikeGuard.current.begin(post.id)) return
    setLiking(true)
    const before = { likedByMe: Boolean(post.likedByMe), likeCount: post.likeCount }
    const optimistic = togglePostLikeSnapshot(before)
    setPost((current) => current ? { ...current, ...optimistic } : current)
    publishPostLikeSnapshot(post.id, optimistic)
    try {
      const response = optimistic.likedByMe ? await repliesApi.likePost(post.id) : await repliesApi.unlikePost(post.id)
      const confirmed = confirmPostLikeSnapshot(response)
      setPost((current) => current ? { ...current, ...confirmed } : current)
      publishPostLikeSnapshot(post.id, confirmed)
    } catch (error) {
      setPost((current) => current ? { ...current, ...before } : current)
      publishPostLikeSnapshot(post.id, before)
      setErrorMessage(postLikeErrorMessage(error, status === 'authenticated', Boolean(apiClient.getAccessToken())))
    } finally {
      postLikeGuard.current.end(post.id)
      setLiking(false)
    }
  }

  const toggleReplyLike = async (reply: PostReply) => {
    const nextLiked = !reply.liked
    setReplies((current) => updateReplyTree(current, reply.id, (item) => ({ ...item, liked: nextLiked, likeCount: Math.max(0, item.likeCount + (nextLiked ? 1 : -1)) })))
    if (pinned?.id === reply.id) setPinned((current) => current ? { ...current, liked: nextLiked, likeCount: Math.max(0, current.likeCount + (nextLiked ? 1 : -1)) } : current)
    try {
      const response = nextLiked ? await repliesApi.like(reply.id) : await repliesApi.unlike(reply.id)
      setReplies((current) => updateReplyTree(current, reply.id, (item) => ({ ...item, liked: response.isLiked, likeCount: response.likeCount })))
      if (pinned?.id === reply.id) setPinned((current) => current ? { ...current, liked: response.isLiked, likeCount: response.likeCount } : current)
    } catch (error) {
      setReplies((current) => updateReplyTree(current, reply.id, (item) => ({ ...item, liked: !nextLiked, likeCount: Math.max(0, item.likeCount + (nextLiked ? -1 : 1)) })))
      setErrorMessage(getUserFacingErrorMessage(error, '点赞失败，请稍后重试'))
    }
  }

  const insertCommentEmoji = (emoji: string) => {
    if (sending || voiceRecordingBusy || voiceOwnerRef.current !== voiceOwner) return
    const selection = commentSelection.current
    const start = Math.max(0, Math.min(content.length, selection?.start ?? content.length))
    const end = Math.max(start, Math.min(content.length, selection?.end ?? content.length))
    const next = content.slice(0, start) + emoji + content.slice(end)
    if (next.length > 5000) return
    commentSelection.current = { start: start + emoji.length, end: start + emoji.length }
    setContent(next)
    setReplyDraft(voiceOwner, next)
  }

  const selectCommentSticker = (sticker: StickerPreview) => {
    if (sending || voiceRecordingBusy || voiceDraftRef.current || voiceOpen || images.length || voiceOwnerRef.current !== voiceOwner) return
    setStickerChoice({ owner: voiceOwner, sticker })
    setPickerMode(null)
  }

  const uploadCommentImage=async(item:CommentAttachment)=>{
    const session=apiClient.getSessionGeneration()
    const current=()=>commentMounted.current&&voiceOwnerRef.current===item.owner&&apiClient.getSessionGeneration()===session&&imagesRef.current.has(item.id)
    if(!current())return
    setCommentImages(rows=>rows.map(row=>row.id===item.id?{...row,state:'uploading'}:row))
    try{
      const file=new File(item.uri)
      if(!file.exists||file.size<=0||file.size>20*1024*1024)throw Error('请选择不超过20MB的有效图片。')
      const form=new FormData();form.append('file',file,item.name)
      if(!current())return
      const result=await phase4Api.uploadContentImage(form)
      if(!current())return
      if(!commentMediaUrl(result.url))throw Error('图片上传地址无效，请重试。')
      setCommentImages(rows=>rows.map(row=>row.id===item.id?{...row,state:'ready',url:result.url}:row))
    }catch(error){if(current()){setCommentImages(rows=>rows.map(row=>row.id===item.id?{...row,state:'failed'}:row));setErrorMessage(postRequestErrorMessage(error,'评论图片上传失败，请重试'))}}
  }
  const chooseCommentImages=async()=>{
    if(sending||voiceRecordingBusy||voiceDraftRef.current||voiceOpen||selectedSticker||images.length>=9||imagePickerLock.current===voiceOwner)return
    const owner=voiceOwner,session=apiClient.getSessionGeneration();imagePickerLock.current=owner
    const current=()=>commentMounted.current&&voiceOwnerRef.current===owner&&apiClient.getSessionGeneration()===session
    try{
      Keyboard.dismiss();setPickerMode(null)
      const selection=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsMultipleSelection:true,selectionLimit:9-images.length,quality:1,allowsEditing:false})
      if(!current()||selection.canceled)return
      const next:CommentAttachment[]=selection.assets.slice(0,9-images.length).filter(asset=>asset.type!=='video').map(asset=>({id:randomUUID(),owner,uri:asset.uri,name:resolveImageFilename(asset.fileName,asset.uri,resolveImageMimeType(asset.mimeType,asset.uri)),state:'uploading'}))
      next.forEach(item=>imagesRef.current.add(item.id));setCommentImages(rows=>[...rows,...next]);for(const item of next){if(!current())break;await uploadCommentImage(item)}
    }catch(error){if(current())setErrorMessage(postRequestErrorMessage(error,'无法添加评论图片'))}finally{if(imagePickerLock.current===owner)imagePickerLock.current=null}
  }
  const removeCommentImage=(id:string)=>{imagesRef.current.delete(id);setCommentImages(rows=>rows.filter(row=>row.id!==id))}

  const submitReply = async () => {
    const text = content.trim()
    const draft=voiceDraftRef.current
    const apiGeneration=apiClient.getSessionGeneration()
    if ((!draft&&!selectedSticker&&!images.length&&text.length<2)||imagesBlocked||sending||voiceRecordingBusy||voiceSendLock.current===voiceOwner||!post||voiceOwnerRef.current!==voiceOwner) return
    const identity=voiceOwnerRef.current
    if(draft&&(selectedSticker||images.length)||selectedSticker&&images.length){setErrorMessage('语音、图片和表情包不可同时添加');return}
    if(draft&&(draft.ownerKey!==identity||!voicePermission?.seconds)){setErrorMessage('語音權限已變更，請重新確認');return}
    if(draft&&replyingTo&&!voicePermission?.nestedReplyEnabled){setErrorMessage('目前未開放樓中樓語音');return}
    if(draft&&text&&!voicePermission?.textWithVoiceEnabled){setErrorMessage('目前不支持文字與語音組合');return}
    voiceSendLock.current=identity
    setSending(true)
    try {
      const parentId = replyingTo ? replyingTo.parentId || replyingTo.id : undefined
      let voiceResourceId:string|undefined
      if(draft){const file=new File(draft.uri);if(!file.exists||file.size<=0)throw Error('錄音草稿已失效');const bytes=await file.arrayBuffer();if(voiceOwnerRef.current!==identity||apiGeneration!==apiClient.getSessionGeneration())return;const uploaded=await voiceCommentApi.upload(post.id,draft.requestKey,bytes,draft.effect);if(voiceOwnerRef.current!==identity||apiGeneration!==apiClient.getSessionGeneration())return;voiceResourceId=uploaded.resourceId}
      const urls=images.map(image=>image.url).filter((url):url is string=>typeof url==='string')
      if(urls.length!==images.length)return
      if(urls.length)await repliesApi.create(post.id, text, parentId,voiceResourceId,undefined,urls)
      else await repliesApi.create(post.id, text, parentId,voiceResourceId,selectedSticker?.id)
      if(!commentMounted.current||voiceOwnerRef.current!==identity||apiGeneration!==apiClient.getSessionGeneration())return
      discardVoiceDraft(draft);updateVoiceDraft(null);setVoiceOpen(false)
      setContent('')
      setStickerChoice(null);imagesRef.current.clear();setCommentImages([]);setPickerMode(null);commentSelection.current=null
      setComposerExpanded(false)
      Keyboard.dismiss()
      clearReplyDraft(identity)
      setReplyingTo(null)
      setPost((current) => current ? { ...current, replyCount: current.replyCount + 1 } : current)
      publishPostMutation({ type: 'updated', postId: post.id, patch: { replyCount: post.replyCount + 1 } })
      await loadReplies(1, true)
    } catch (error) {
      if(voiceOwnerRef.current===identity)setErrorMessage(postRequestErrorMessage(error, '回复失败，请稍后重试'))
    } finally {
      if(voiceSendLock.current===identity)voiceSendLock.current=null; if(voiceOwnerRef.current===identity)setSending(false)
    }
  }

  const changeReplySort = (sort: ReplySort) => {
    if (sort === replySort) return
    cancelFocus();setFocusState('idle');setFocusNotice('')
    setReplySort(sort)
  }

  const togglePostFavorite = async () => {
    if (!authReady || status !== 'authenticated' || !user || !post || favoriteMutationLock.current) return
    favoriteMutationLock.current = true
    setFavoriting(true)
    try {
      const result = await postsApi.setFavorite(post.id, !Boolean(post.favoritedByMe))
      setPost((current) => current ? { ...current, favoritedByMe: result.isFavorited, favoriteCount: result.favoriteCount } : current)
    } catch (error) {
      setErrorMessage(postRequestErrorMessage(error, '收藏操作暂时失败，请稍后重试'))
    } finally {
      favoriteMutationLock.current = false
      setFavoriting(false)
    }
  }

  const reviewTopicSubmission = useCallback((reply: PostReply, nextStatus: 'APPROVED' | 'REJECTED') => {
    const submission = reply.topicActivitySubmission
    if (!canReviewTopicActivity || !submission || reviewingSubmissionId) return
    const alreadyCounted = nextStatus === 'APPROVED' && submission.alreadyCounted
    const message = nextStatus === 'APPROVED'
      ? alreadyCounted ? '该用户已计入本活动；本次通过不会重复累计活动次数或重复获得奖励。仍要通过这条评论吗？' : '确认通过这条活动参与评论？'
      : '确认拒绝这条活动参与评论？'
    Alert.alert(nextStatus === 'APPROVED' ? '通过参与评论' : '拒绝参与评论', message, [
      { text: '取消', style: 'cancel' },
      { text: nextStatus === 'APPROVED' ? '通过' : '拒绝', style: nextStatus === 'REJECTED' ? 'destructive' : 'default', onPress: () => {
        setReviewingSubmissionId(submission.id)
        void activitiesApi.reviewSubmission(submission.id, nextStatus).then((result) => {
          const update = (item: PostReply): PostReply => item.topicActivitySubmission?.id === submission.id
            ? { ...item, topicActivitySubmission: { ...item.topicActivitySubmission, status: result.submission.status, rejectReason: result.submission.rejectReason, alreadyCounted: result.alreadyCounted } }
            : item
          setReplies((current) => updateReplyTree(current, reply.id, update))
          setPinned((current) => current?.id === reply.id ? update(current) : current)
        }).catch(async (error) => {
          setErrorMessage(postRequestErrorMessage(error, '审核操作失败，请稍后重试'))
        }).finally(() => setReviewingSubmissionId(null))
      } },
    ])
  }, [canReviewTopicActivity, reviewingSubmissionId])

  const deleteReply = (reply: PostReply) => {
    const parentPostId = post?.id
    const deleteNow = async () => {
      setDeletingReplyId(reply.id)
      try {
        const result = await repliesApi.remove(reply.id)
        setReplies((current) => removeReplyTree(current, reply.id))
        if (pinned && replyTreeContains(reply, pinned.id)) setPinned(null)
        setPost((current) => current ? { ...current, replyCount: result.replyCount } : current)
        if (parentPostId) publishPostMutation({ type: 'updated', postId: parentPostId, patch: { replyCount: result.replyCount } })
      } catch (error) {
        setErrorMessage(getUserFacingErrorMessage(error, '删除评论失败，请稍后重试'))
      } finally {
        setDeletingReplyId(null)
      }
    }
    Alert.alert(reply.parentId ? '删除这条回复？' : '删除这条评论？', reply.parentId ? '此操作会移除该回复。' : '这条评论及其楼中楼回复会一并删除。', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => { void deleteNow() } },
    ])
  }

  const deletePost = () => {
    if (!post || post.canDelete !== true || voiceOwnerRef.current !== voiceOwner) return
    const targetPostId = post.id
    const identity = voiceOwnerRef.current
    const apiGeneration = apiClient.getSessionGeneration()
    setPostMenuVisible(false)
    Alert.alert('删除帖子？', '删除后，这条帖子将从内容列表中移除。', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => {
        void (async () => {
          try {
            if(identity!==voiceOwnerRef.current||apiGeneration!==apiClient.getSessionGeneration())return
            await postsApi.delete(targetPostId)
            if(identity!==voiceOwnerRef.current)return
            publishPostDeleted(targetPostId)
            router.back()
          } catch (error) {
            if(identity===voiceOwnerRef.current)setErrorMessage(getUserFacingErrorMessage(error, '删除帖子失败，请稍后重试'))
          }
        })()
      } },
    ])
  }

  const togglePostState = async (field: 'isPinned' | 'isFeatured') => {
    if (!post || post.canManagePosts !== true || managementBusy || voiceOwnerRef.current !== voiceOwner) return
    const identity = voiceOwnerRef.current
    const targetPostId = post.id
    const value = !Boolean(post[field])
    setManagementBusy(true)
    setPostMenuVisible(false)
    try {
      const response = await postsApi.setManagementState(targetPostId, { [field]: value })
      if(identity!==voiceOwnerRef.current||response.post.id!==targetPostId)return
      const patch = { isPinned: response.post.isPinned, isFeatured: response.post.isFeatured }
      setPost((current) => current ? { ...current, ...patch } : current)
      publishPostMutation({ type: 'updated', postId: targetPostId, patch })
    } catch (error) {
      if(identity===voiceOwnerRef.current)setErrorMessage(getUserFacingErrorMessage(error, '帖子管理操作失败，请刷新后重试'))
    } finally {
      if(identity===voiceOwnerRef.current)setManagementBusy(false)
    }
  }

  const toggleProfilePin = async () => {
    if (!post || post.canProfilePin !== true || post.author.id !== user?.id || managementBusy || voiceOwnerRef.current !== voiceOwner) return
    const identity = voiceOwnerRef.current
    const targetPostId = post.id
    setManagementBusy(true)
    setPostMenuVisible(false)
    try {
      const response = await postsApi.setProfilePin(targetPostId, !post.profilePinnedAt)
      if (identity !== voiceOwnerRef.current || response.postId !== targetPostId) return
      const profilePinnedAt = response.profilePinnedAt
      setPost(current => current?.id === targetPostId ? { ...current, profilePinnedAt } : current)
      publishPostMutation({ type: 'updated', postId: targetPostId, patch: { profilePinnedAt } })
    } catch (error) {
      if (identity === voiceOwnerRef.current) setErrorMessage(getUserFacingErrorMessage(error, '个人主页置顶操作失败，请稍后重试'))
    } finally {
      if (identity === voiceOwnerRef.current) setManagementBusy(false)
    }
  }

  const scrollToComments = () => {
    Keyboard.dismiss()
    repliesListRef.current?.scrollToOffset({ offset: Math.max(0, commentsAnchorY.current), animated: true })
  }

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后即可查看帖子详情。" /></Screen>
  if (loading) return <LoadingView label="正在加载帖子…" />
  if (notFound) return <Screen><ErrorView title="内容不存在或已不可见" message="这条帖子可能已被删除、过期或不再公开。" /></Screen>
  if (errorMessage && !post) return <Screen><ErrorView message={errorMessage} onRetry={() => void load()} /></Screen>
  if (!post) return <Screen><ErrorView message="帖子暂时无法加载" onRetry={() => void load()} /></Screen>

  const canSharePost = isShareablePublishedPost(post.moderationStatus) && post.visibility === 'PUBLIC' && post.publicationStatus === 'PUBLISHED' && Boolean(post.publishedAt)
  const canAddToCollection = post.author.id === user?.id
  const sharePost = () => {
    if (!canSharePost || voiceOwnerRef.current !== voiceOwner) return
    setPostMenuVisible(false)
    const identity = voiceOwnerRef.current
    const target = { kind: 'post' as const, postId: post.id, title: post.title, summary: post.contentPreview || post.content, authorName: post.author.displayName || post.author.nickname, authorAvatarUrl: authorAvatar(post), publishedAt: post.publishedAt || post.createdAt, imageUrl: firstPostImageCandidates(post.media)[0] || null, imageFallbackUrl: firstPostImageCandidates(post.media)[1] || null }
    requestAnimationFrame(() => {
      if (identity !== voiceOwnerRef.current || focusOwnerRef.current !== focusOwner) return
      void shareGlobalTarget(target).catch(() => Alert.alert('暂时无法分享', '请稍后重试。'))
    })
  }

  const inlineImageSources = richTextImageSources(post.richContent)
  const visibleMedia = post.media.filter(media => !inlineImageSources.has(media.url) && !inlineImageSources.has(resolveMediaUrl(media.url) || ''))

  const header = (
    <View style={styles.content}>
      <View style={styles.authorRow} testID="post-detail-author-identity">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`查看${post.author.nickname}的头像和个人主页`}
          disabled={!authorProfileRoute}
          hitSlop={4}
          onPress={openPostAuthorProfile}
          style={styles.authorAvatarTarget}
          testID="post-detail-author-avatar"
        >
          <Avatar uid={post.author.uid} label={post.author.nickname} size={46} uri={authorAvatar(post)} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`查看${post.author.nickname}的个人主页`}
          disabled={!authorProfileRoute}
          hitSlop={4}
          onPress={openPostAuthorProfile}
          style={styles.authorTextTarget}
          testID="post-detail-author-name"
        >
          <Text numberOfLines={1} style={[styles.author, { color: theme.colors.text }]}>{post.author.nickname}</Text>
          <Text numberOfLines={1} style={[styles.meta, { color: theme.colors.textMuted }]}>{formatServerDate(post.createdAt)} · {post.board.name}</Text>
        </Pressable>
      </View>
      <Text style={[styles.title, { color: theme.colors.text }]}>{post.title}</Text>
      <View style={styles.topics}>{post.topics.map((topic) => <Text key={topic.id} style={[styles.topic, { color: theme.colors.accent, backgroundColor: theme.colors.accentSoft }]}>#{topic.name}</Text>)}</View>
      <RichTextRenderer content={post.richContent} fallbackText={post.content} />
      {visibleMedia.length ? <View style={styles.media}>{visibleMedia.map((media, index) => {
        const aspectRatio = media.width && media.height ? media.width / media.height : 1.5
        return <LiveMedia key={media.id} cover={media.url} video={media.videoUrl} active={viewerIndex === null}
          onOpen={() => setViewerIndex(index)} style={[styles.mediaImage, { aspectRatio }]} />
      })}</View> : null}
      <View style={[styles.stats, { borderColor: theme.colors.border }]}><Text style={[styles.meta, { color: theme.colors.textMuted }]}>回复 {post.replyCount}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>浏览 {post.viewCount}</Text></View>
      <View onLayout={(event) => { commentsAnchorY.current = event.nativeEvent.layout.y;showCommentsFromNotice() }} style={styles.replyHeader} testID="post-comments-anchor"><Text style={[styles.replyHeading, { color: theme.colors.text }]}>评论</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{post.replyCount} 条</Text></View>
      {focusState==='unavailable'?<Text style={[styles.meta,{color:theme.colors.textMuted}]}>该评论已被删除或暂不可查看。</Text>:focusState==='failed'?<Pressable accessibilityRole="button" onPress={retryFocus}><Text style={{color:theme.colors.accent,fontSize:13}}>暂时无法定位评论 · 重试</Text></Pressable>:focusNotice?<Pressable accessibilityRole="button" onPress={beginFocus}><Text style={{color:theme.colors.accent,fontSize:13}}>{focusNotice}</Text></Pressable>:null}
      <View style={styles.sortRow}>
        {([['floor', '楼层'], ['latest', '最新'], ['hot', '热门']] as const).map(([sort, label]) => (
          <Pressable key={sort} onPress={() => changeReplySort(sort)} style={[styles.sortChip, { borderColor: replySort === sort ? theme.colors.accent : theme.colors.border, backgroundColor: replySort === sort ? theme.colors.accentSoft : theme.colors.surface }]}>
            <Text style={{ color: replySort === sort ? theme.colors.accent : theme.colors.textMuted, fontSize: 12 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {canReviewTopicActivity ? <View style={styles.topicReviewFilters} accessibilityLabel="话题活动审核筛选">
        {([['ALL', '全部'], ['PENDING', '待审核'], ['APPROVED', '已通过'], ['REJECTED', '已拒绝']] as const).map(([filter, label]) => (
          <Pressable key={filter} accessibilityRole="button" accessibilityState={{ selected: topicReviewFilter === filter }} onPress={() => setTopicReviewFilter(filter)} style={[styles.sortChip, { borderColor: topicReviewFilter === filter ? theme.colors.accent : theme.colors.border, backgroundColor: topicReviewFilter === filter ? theme.colors.accentSoft : theme.colors.surface }]}>
            <Text style={{ color: topicReviewFilter === filter ? theme.colors.accent : theme.colors.textMuted, fontSize: 12 }}>{label}</Text>
          </Pressable>
        ))}
      </View> : null}
      {errorMessage ? <Text style={[styles.inlineError, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
    </View>
  )

  return (
    <VoicePlaybackProvider><Screen edges={['top']}>
      <View pointerEvents="box-none" style={[styles.topBar, { borderBottomColor: theme.colors.border }]} testID="post-detail-top-bar"><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text pointerEvents="none" style={[styles.topTitle, { color: theme.colors.text }]}>帖子详情</Text><View style={styles.topActions}>{canSharePost || canAddToCollection || post.canProfilePin === true || post.canDelete === true || (postActions && (postActions.edit || postActions.pin || postActions.feature)) ? <Pressable accessibilityRole="button" accessibilityLabel="分享与帖子操作" disabled={managementBusy} hitSlop={8} onPress={() => setPostMenuVisible(true)} style={styles.menuTrigger} testID="post-detail-menu-trigger"><Svg width={23} height={23} viewBox="0 0 24 24" accessible={false}><Path d={DETAIL_SEND_PATH} fill="none" stroke={theme.colors.accent} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg></Pressable> : null}</View></View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        <View ref={viewportRef} collapsable={false} style={styles.flex}>
        <FlatList
          ref={repliesListRef}
          onScrollBeginDrag={()=>{cancelFocus();stopLiveMedia()}}
          onScroll={event=>{offsetY.current=event.nativeEvent.contentOffset.y}}
          scrollEventThrottle={32}
          onContentSizeChange={(_width,height)=>{contentHeight.current=height;focusLaidOut()}}
          removeClippedSubviews={focusState==='found'?false:undefined}
          maintainVisibleContentPosition={{minIndexForVisible:1}}
          onScrollToIndexFailed={info=>{if(focusTask.current){repliesListRef.current?.scrollToOffset({offset:commentsAnchorY.current+info.averageItemLength*info.index,animated:false});focusLaidOut()}}}
          contentContainerStyle={commentRows.length ? styles.list : styles.emptyList}
          data={commentRows}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={<>{header}{replyStartPage>1?<Pressable accessibilityRole="button" disabled={loadingReplies} onPress={()=>void loadReplies(replyStartPage-1,false,replySort,undefined,true)} style={{padding:12,alignItems:'center'}}><Text style={{color:theme.colors.accent,fontSize:13}}>加载更早评论</Text></Pressable>:null}</>}
          ListEmptyComponent={loadingReplies ? <ActivityIndicator color={theme.colors.accent} style={styles.emptySpinner} /> : <Text style={[styles.noComments, { color: theme.colors.textMuted }]}>还没有评论，来聊聊吧。</Text>}
          ListFooterComponent={loadingReplies && commentRows.length ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : null}
          onEndReached={() => { if (replyHasMore && !loadingReplies) void loadReplies(replyPage + 1, false) }}
          onEndReachedThreshold={0.4}
          onRefresh={() => void load(true)}
          refreshing={refreshing}
          renderItem={({ item }) => <CommentRow reply={item} onReply={reply => { setReplyingTo(reply); setComposerExpanded(true) }} onLike={(reply) => { void toggleReplyLike(reply) }} onDelete={deleteReply} currentUserId={user?.id} canManageReplies={Boolean(post.canManageReplies)} deletingReplyId={deletingReplyId} canReviewTopicActivity={canReviewTopicActivity} reviewing={reviewingSubmissionId === item.topicActivitySubmission?.id} onReview={reviewTopicSubmission} focusedId={focusState==='found'?focusId:undefined} onFocusNode={attachFocusNode} onFocusLayout={focusLaidOut} />}
        />
        </View>
        <View style={[styles.composer, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border, paddingBottom: Math.max(insets.bottom, 6) }]}>
          {replyingTo ? <View style={styles.replyingRow}><Text style={[styles.meta, { color: theme.colors.textMuted }]}>回复 {replyingTo.author.nickname}</Text><Pressable onPress={() => setReplyingTo(null)}><Text style={{ color: theme.colors.accent }}>取消</Text></Pressable></View> : null}
          {voiceOpen&&voicePermission?<VoiceCommentRecorder key={voiceOwner} permission={voicePermission} ownerKey={voiceOwner} draft={voiceDraft} onDraft={updateVoiceDraft} onClose={()=>setVoiceOpen(false)} onBusyChange={setVoiceRecordingBusy} disabled={sending}/>:null}
          {voiceDraft&&!voiceOpen?<View style={styles.replyingRow}><Text style={[styles.meta,{color:theme.colors.textMuted}]}>語音草稿 · {(voiceDraft.durationMs/1000).toFixed(1)}秒</Text><Pressable onPress={()=>{discardVoiceDraft(voiceDraft);updateVoiceDraft(null)}}><Text style={{color:theme.colors.danger}}>移除</Text></Pressable></View>:null}
          {composerExpanded ? <View testID="post-detail-expanded-composer" style={styles.expandedComposer}>
            <TextInput autoFocus accessibilityLabel="评论内容" editable={!sending} multiline maxLength={5000}
              onSelectionChange={event => { commentSelection.current = event.nativeEvent.selection }}
              onChangeText={value => { setContent(value); setReplyDraft(voiceOwner, value) }} placeholder="说点什么..." placeholderTextColor={theme.colors.textMuted}
              style={[styles.expandedReplyInput, { color: theme.colors.text, backgroundColor: theme.colors.surfaceMuted }]} value={content} />
            {selectedSticker ? <View style={styles.selectedStickerRow}><Image source={{ uri: resolveMediaUrl(selectedSticker.url) || undefined }} resizeMode="contain" style={styles.selectedSticker} /><Text style={{ color: theme.colors.textMuted, flex: 1 }} numberOfLines={1}>{selectedSticker.name}</Text><Pressable accessibilityRole="button" accessibilityLabel="移除已选表情" onPress={() => setStickerChoice(null)} disabled={sending} style={styles.composerTool}><SymbolView name={{ ios: 'xmark.circle', android: 'cancel', web: 'cancel' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.textMuted} size={20} /></Pressable></View> : null}
            {images.length?<View style={{flexDirection:'row',flexWrap:'wrap',gap:5}}>{images.map(item=><View key={item.id} style={{width:54,gap:2}}><Image source={{uri:item.url?resolveMediaUrl(item.url)||item.uri:item.uri}} resizeMode="cover" style={{height:48,width:48,borderRadius:5,backgroundColor:theme.colors.surfaceMuted}}/>{item.state==='uploading'?<ActivityIndicator size="small" color={theme.colors.accent}/>:item.state==='failed'?<Pressable accessibilityRole="button" accessibilityLabel="重试评论图片" onPress={()=>void uploadCommentImage(item)}><Text style={{fontSize:10,color:theme.colors.danger}}>重试</Text></Pressable>:null}<Pressable accessibilityRole="button" accessibilityLabel="移除评论图片" disabled={sending} onPress={()=>removeCommentImage(item.id)}><Text style={{color:theme.colors.textMuted,fontSize:12}}>移除</Text></Pressable></View>)}</View>:null}
            <View style={styles.composerTools}>
              <Pressable testID="post-comment-emoji" accessibilityRole="button" accessibilityLabel="选择 Emoji 和表情包" disabled={sending || voiceRecordingBusy} onPress={() => { Keyboard.dismiss(); setPickerMode(mode => mode === 'emoji' ? null : 'emoji') }} style={styles.composerTool}>
                <SymbolView name={{ ios: 'face.smiling', android: 'sentiment_satisfied', web: 'sentiment_satisfied' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={pickerMode === 'emoji' ? theme.colors.accent : theme.colors.textMuted} size={23} />
              </Pressable>
              <Pressable testID="post-comment-image" accessibilityRole="button" accessibilityLabel="添加评论图片" disabled={sending||voiceRecordingBusy||!!selectedSticker||!!voiceDraft||voiceOpen||images.length>=9} onPress={()=>void chooseCommentImages()} style={[styles.composerTool,{opacity:selectedSticker||voiceDraft||voiceOpen?0.4:1}]}>
                <SymbolView name={{ ios: 'photo', android: 'image', web: 'image' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.textMuted} size={23} />
              </Pressable>
              {voicePermission?.enabled ? <Pressable testID="post-comment-microphone" accessibilityRole="button" accessibilityLabel="語音評論" disabled={sending || voiceRecordingBusy || !!selectedSticker || !!images.length} onPress={() => { Keyboard.dismiss(); setPickerMode(null); setVoiceOpen(value => !value) }} style={[styles.composerTool, { opacity: selectedSticker || images.length ? 0.4 : 1 }]}>
                <SymbolView name={{ ios: 'mic', android: 'mic', web: 'mic' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={voiceOpen ? theme.colors.accent : theme.colors.textMuted} size={25} />
                {!voicePermission.seconds ? <View style={styles.micLock}><SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.accent} size={11} /></View> : null}
              </Pressable> : null}
              <View style={styles.composerSpacer} />
              <Pressable accessibilityRole="button" accessibilityLabel="收起评论输入框" disabled={sending || voiceRecordingBusy} onPress={() => { Keyboard.dismiss(); setPickerMode(null); setVoiceOpen(false); setComposerExpanded(false) }} style={styles.composerTool}><Text style={{ color: theme.colors.textMuted, fontSize: 13 }}>收起</Text></Pressable>
              <Pressable accessibilityRole="button" testID="post-comment-send" disabled={sending || voiceRecordingBusy || (imagesBlocked || content.trim().length < 2 && !voiceDraft && !selectedSticker && !images.length)} onPress={() => void submitReply()} style={[styles.sendReply, { backgroundColor: theme.colors.accent, opacity: sending || voiceRecordingBusy || (imagesBlocked || content.trim().length < 2 && !voiceDraft && !selectedSticker && !images.length) ? 0.5 : 1 }]}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{sending ? '发送中' : '发送'}</Text></Pressable>
            </View>
            {pickerMode ? <CommentStickerPicker key={voiceOwner + ':' + pickerMode} initialMode={pickerMode} onClose={() => setPickerMode(null)} onEmoji={insertCommentEmoji} onSticker={selectCommentSticker} stickerDisabled={Boolean(voiceDraft || voiceOpen || voiceRecordingBusy || images.length)} stickerDisabledReason={images.length?'已添加图片，暂不能同时发送表情包。':undefined} /> : null}
          </View> : <View style={styles.actionBar} testID="post-detail-bottom-action-bar">
            <View style={[styles.replyTriggerArea, { backgroundColor: theme.colors.surfaceMuted }]}>
              <Pressable accessibilityRole="button" onPress={() => setComposerExpanded(true)} style={styles.replyTrigger} testID="post-detail-reply-trigger">
                <Text numberOfLines={1} style={{ color: theme.colors.textMuted, fontSize: 13 }}>说点什么...</Text>
              </Pressable>
            </View>
            <DetailActionItem testID="post-detail-like-item">
              <PostLikeButton
                liked={Boolean(post.likedByMe)}
                count={post.likeCount}
                pending={liking}
                disabled={!authReady || status !== 'authenticated' || !user}
                size={DETAIL_ACTION_ICON_SIZE}
                iconSlotSize={28}
                countFontSize={15}
                countLineHeight={20}
                emptyLabel="点赞"
                onPress={() => void togglePostLike()}
              />
            </DetailActionItem>
            <DetailActionItem
              accessibilityLabel={post.favoritedByMe ? '取消收藏' : '收藏'}
              disabled={favoriting || !authReady || status !== 'authenticated' || !user}
              icon={<Svg width={DETAIL_ACTION_ICON_SIZE} height={DETAIL_ACTION_ICON_SIZE} viewBox="0 0 24 24" accessible={false}><Path d={DETAIL_STAR_PATH} fill={post.favoritedByMe ? theme.colors.accent : 'none'} stroke={post.favoritedByMe ? theme.colors.accent : theme.colors.textMuted} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></Svg>}
              label="收藏"
              count={post.favoriteCount}
              onPress={() => void togglePostFavorite()}
              testID="post-detail-favorite-item"
            />
            <DetailActionItem
              accessibilityLabel={post.replyCount > 0 ? `查看评论，${post.replyCount} 条` : '查看评论'}
              icon={<Svg width={DETAIL_ACTION_ICON_SIZE} height={DETAIL_ACTION_ICON_SIZE} viewBox="0 0 24 24" accessible={false}><Path d={DETAIL_COMMENT_PATH} fill="none" stroke={theme.colors.textMuted} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></Svg>}
              label="评论"
              count={post.replyCount}
              onPress={scrollToComments}
              testID="post-detail-comment-action"
            />
          </View>}
        </View>
      </KeyboardAvoidingView>
      {viewerIndex !== null ? <PostMediaViewer items={visibleMedia} initialIndex={viewerIndex} onClose={() => setViewerIndex(null)} /> : null}
      <Modal visible={postMenuVisible} transparent animationType="none" onRequestClose={() => setPostMenuVisible(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭帖子操作菜单" onPress={() => setPostMenuVisible(false)} style={styles.menuBackdrop}>
          <Pressable onPress={(event) => event.stopPropagation()} style={[styles.menuSheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} testID="post-detail-menu">
            <Text style={[styles.menuTitle, { color: theme.colors.text }]}>帖子操作</Text>
            {canSharePost ? <MenuAction label="分享帖子" onPress={sharePost} /> : null}
            {canAddToCollection ? <MenuAction label="加入合集" onPress={() => { setPostMenuVisible(false); setCollectionActionsVisible(true) }} /> : null}
            {post.canProfilePin === true && canAddToCollection ? <MenuAction label={post.profilePinnedAt ? '取消个人主页置顶' : '个人主页置顶'} onPress={() => { void toggleProfilePin() }} disabled={managementBusy} /> : null}
            {postActions?.edit ? <MenuAction label="编辑帖子" onPress={() => { setPostMenuVisible(false); router.push({ pathname: '/create-post', params: { editPostId: post.id } }) }} /> : null}
            {postActions?.pin ? <MenuAction label={post.isPinned ? '取消广场置顶' : '广场置顶'} onPress={() => { void togglePostState('isPinned') }} disabled={managementBusy} /> : null}
            {postActions?.feature ? <MenuAction label={post.isFeatured ? '取消精华' : '设为精华'} onPress={() => { void togglePostState('isFeatured') }} disabled={managementBusy} /> : null}
            {post.canDelete === true ? <MenuAction destructive label="删除帖子" onPress={deletePost} /> : null}
            <Pressable accessibilityRole="button" onPress={() => setPostMenuVisible(false)} style={styles.menuCancel}><Text style={{ color: theme.colors.textMuted }}>取消</Text></Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      {collectionActionsVisible && canAddToCollection ? <PostCollectionActions key={voiceOwner} visible postId={post.id} onClose={() => setCollectionActionsVisible(false)} /> : null}
    </Screen></VoicePlaybackProvider>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  back: { fontSize: 14, fontWeight: '600' },
  topTitle: { fontSize: 15, fontWeight: '600' },
  topActions: { minWidth: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  menuTrigger: { width: 48, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 2 },
  menuBackdrop: { flex: 1, justifyContent: 'flex-end', padding: 16, paddingBottom: 24, backgroundColor: '#0007' },
  menuSheet: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: 14, gap: 2 },
  menuTitle: { fontSize: 15, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 10 },
  menuAction: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 8 },
  menuCancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#80808044', marginTop: 4 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 1 },
  authorAvatarTarget: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  authorTextTarget: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center', paddingVertical: 4 },
  author: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 12 },
  title: { marginTop: 18, fontSize: 23, lineHeight: 31, fontWeight: '700' },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 12 },
  topic: { paddingHorizontal: 7, paddingVertical: 4, fontSize: 12 },
  media: { gap: 10, marginTop: 10 },
  mediaImage: { width: '100%', maxHeight: 420, backgroundColor: '#00000008' },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 20, paddingTop: 14, borderTopWidth: 1 },
  replyHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 26, marginBottom: 4 },
  replyHeading: { fontSize: 18, fontWeight: '700' },
  sortRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  topicReviewFilters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  topicReviewRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 8, paddingVertical: 7 },
  topicReviewStatus: { fontSize: 12, fontWeight: '600' },
  topicReviewHint: { fontSize: 11 },
  topicReviewAction: { fontSize: 12, fontWeight: '700', paddingHorizontal: 4, paddingVertical: 3 },
  sortChip: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 2 },
  inlineError: { marginTop: 8, fontSize: 13 },
  list: { paddingBottom: 18 },
  emptyList: { flexGrow: 1, paddingBottom: 18 },
  emptySpinner: { paddingVertical: 24 },
  noComments: { paddingHorizontal: 16, paddingVertical: 18 },
  footer: { paddingVertical: 18 },
  comment: { marginHorizontal: 12, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  commentIdentity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  commentAuthor: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  commentName: { flexShrink: 1, minWidth: 0, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  commentTime: { flexShrink: 1, minWidth: 0, fontSize: 11, lineHeight: 18, includeFontPadding: false, textAlignVertical: 'center' },
  pinned: { fontSize: 12, fontWeight: '700' },
  commentFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  commentActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0, marginLeft: 'auto', gap: 2 },
  actionText: { fontSize: 12, lineHeight: 18, includeFontPadding: false, textAlignVertical: 'center' },
  commentAction: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  commentLike: { minHeight: 44, minWidth: 44, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, gap: 4 },
  children: { marginTop: 2, marginLeft: 10, paddingLeft: 2, borderLeftWidth: StyleSheet.hairlineWidth },
  composer: { paddingHorizontal: 10, paddingTop: 6, paddingBottom: 6, borderTopWidth: 1 },
  replyingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4, paddingBottom: 6 },
  actionBar: { width: '100%', height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 0 },
  replyTriggerArea: { flex: 1, minWidth: 0, height: 44, borderRadius: 8, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11 },
  replyTrigger: { flex: 1, minWidth: 0, height: 44, justifyContent: 'center' },
  expandedComposer: { gap: 4, paddingTop: 4 },
  expandedReplyInput: { minHeight: 46, maxHeight: 104, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, lineHeight: 21, textAlignVertical: 'top' },
  composerTools: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  composerTool: { width: 42, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  micLock: { position: 'absolute', bottom: 4, right: 5 },
  composerSpacer: { flex: 1 },
  sendReply: { minHeight: 36, minWidth: 65, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  selectedStickerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 3 },
  selectedSticker: { width: 43, height: 43 },
})
