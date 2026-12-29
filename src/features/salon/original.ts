import { File,Paths } from 'expo-file-system'
import { Asset,getPermissionsAsync,requestPermissionsAsync } from 'expo-media-library'
import { randomUUID } from 'expo-crypto'
import { fetch as nativeFetch } from 'expo/fetch'
import { apiClient } from '@/src/api/client'
import { env } from '@/src/config/env'
import { isReviewImageBytes } from '@/src/lib/private-review-media'
import { salonId,SALON_MAX_FILE_SIZE } from './contracts'

export function salonOriginalUrl(base:string|null,id:string):string|null{
 if(!base||!salonId(id))return null
 try{const origin=new URL(base);if(origin.protocol!=='https:'||origin.pathname!=='/'||origin.search||origin.hash||origin.username||origin.password)return null
 return new URL('/api/salon/media/'+encodeURIComponent(id)+'/original?mode=download',origin.origin).toString()}catch{return null}
}
export async function saveSalonOriginal(id:string,current:()=>boolean){
 const generation=apiClient.getSessionGeneration(),token=apiClient.getAccessToken(),url=salonOriginalUrl(env.apiBaseUrl,id)
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90_000)
 let file:File|undefined
 const check=()=>{if(!current()||apiClient.getSessionGeneration()!==generation||controller.signal.aborted)throw Error('会话已变化或下载超时')}
 try{
  check();if(!token||!url)throw Error('当前无法下载原图')
  let permission=await getPermissionsAsync(true,['photo']);check()
  if(permission.status!=='granted'&&permission.canAskAgain)permission=await requestPermissionsAsync(true,['photo'])
  check();if(permission.status!=='granted')throw Error('需要相册写入权限')
  const response=await nativeFetch(url,{method:'GET',headers:{...apiClient.getProtectedMediaHeaders(),Authorization:'Bearer '+token,'Cache-Control':'no-store'},credentials:'omit',redirect:'error',signal:controller.signal})
  check();const mime=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),length=Number(response.headers.get('content-length')||'0')
  if(!response.ok||response.redirected||response.url!==url||!['image/jpeg','image/png','image/webp'].includes(mime)||!Number.isFinite(length)||length<0||length>SALON_MAX_FILE_SIZE||!response.body)throw Error('原图暂时无法下载')
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let count=0
  try{for(;;){check();const part=await reader.read();check();if(part.done)break;count+=part.value.length;if(count>SALON_MAX_FILE_SIZE)throw Error('原图超出大小限制');chunks.push(part.value)}}finally{try{await reader.cancel()}catch{}reader.releaseLock()}
  if(!count||(length&&length!==count))throw Error('下载文件不完整')
  const bytes=new Uint8Array(count);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  if(!isReviewImageBytes(bytes,mime))throw Error('原图格式无效')
  check();file=new File(Paths.cache,'salon-original-'+randomUUID()+'.'+(mime==='image/jpeg'?'jpg':mime.split('/')[1]));file.create();file.write(bytes)
  check();await Asset.create(file.uri);check()
 }finally{clearTimeout(timer);controller.abort();if(file?.exists){try{file.delete()}catch{}}}
}
