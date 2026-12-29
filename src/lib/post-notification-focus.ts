import type { PostReply } from '@/src/types/post'
export function safePostReplyFocus(value: unknown): string | undefined {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,191}$/.test(value) ? value : undefined
}
export function containsPostReply(reply: PostReply,id:string):boolean{
  return reply.id===id||Boolean(reply.replies?.some(child=>containsPostReply(child,id)))
}
export function findPostReplyRootIndex(rows:readonly PostReply[],id:string):number {
  return rows.findIndex(row=>containsPostReply(row,id))
}
/** Native target and viewport are measured in the same window coordinate
 * space, then translated back to the list's absolute scroll offset. */
export function postReplyFocusOffset(input:{scroll:number;viewportY:number;viewportHeight:number;targetY:number;targetHeight:number;contentHeight:number}){
  if(!Object.values(input).every(Number.isFinite)||input.viewportHeight<=0||input.targetHeight<=0||input.contentHeight<=0)return null
  const max=Math.max(0,input.contentHeight-input.viewportHeight)
  return Math.min(max,Math.max(0,input.scroll+input.targetY-input.viewportY-12))
}
