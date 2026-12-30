import { apiClient, type ApiClient } from '@/src/api/client'
import { formatPublicUid } from '@/src/lib/user-identity'

type RemarkTarget = { uid:number; userId:string; viewerId:string }
const validId=(id:string)=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,191}$/.test(id)
function verifyTarget(target:RemarkTarget){
  if(!Number.isSafeInteger(target.uid)||target.uid<=0||!validId(target.userId)||!validId(target.viewerId)||target.userId===target.viewerId)throw Error('无效的好友身份')
}
function checkedRemark(value:unknown):string|null{
  if(value!==null&&(typeof value!=='string'||value.length>20))throw Error('好友备注数据暂不可用')
  return value as string|null
}
export async function readFriendRemark(target:RemarkTarget, client:Pick<ApiClient,'get'>=apiClient){
  verifyTarget(target)
  const result=await client.get<{viewerId?:string;results?:Record<string,unknown>[]}>(`/api/friends/list?exactUid=${encodeURIComponent(formatPublicUid(target.uid))}`,{authenticated:true})
  // The legacy unscoped search is not a safe substitute. Require the owner echo,
  // target's internal ID/UID and canonical current-mutual relationship.
  if(result.viewerId!==target.viewerId||!Array.isArray(result.results))throw Error('好友备注身份无法确认')
  const row=result.results.find(item=>item.id===target.userId&&item.uid===target.uid&&item.relationshipStatus==='FRIEND')
  if(!row||!Object.prototype.hasOwnProperty.call(row,'friendRemark'))throw Error('当前好友关系无法确认')
  return checkedRemark(row.friendRemark)
}
export async function saveFriendRemark(target:RemarkTarget, remark:string, client:Pick<ApiClient,'patch'>=apiClient){
  verifyTarget(target)
  const value=remark.trim()
  if(value.length>20)throw Error('备注最多20字')
  const result=await client.patch<{ok?:boolean;data?:{remark?:unknown}}>(`/api/friends/${encodeURIComponent(target.userId)}/remark`,{remark:value},{authenticated:true})
  if(result.ok!==true||!result.data||!Object.prototype.hasOwnProperty.call(result.data,'remark'))throw Error('备注保存结果无法确认')
  return checkedRemark(result.data.remark)
}
export type { RemarkTarget }
