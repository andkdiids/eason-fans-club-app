import { File,FileMode } from 'expo-file-system'
import { fetch as expoFetch } from 'expo/fetch'
import { apiClient } from '@/src/api/client'
import { createNativeVideoUpload, readVideoUploadPolicy, VIDEO_UPLOAD_ENDPOINT } from '@/src/lib/native-video-upload'
export async function getNativeVideoUploadPolicy(){return readVideoUploadPolicy(await apiClient.get<unknown>(VIDEO_UPLOAD_ENDPOINT,{authenticated:true}))}
export function beginNativeVideoUpload(uri:string,requestId:string,current:()=>boolean,onProgress:(bytes:number,total:number)=>void,trim:{startMs:number;endMs:number}|null=null,coverTimeMs:number|null=null){
 const file=new File(uri),generation=apiClient.getSessionGeneration(),size=file.size,modified=file.info().modificationTime
 const isCurrent=()=>current()&&generation===apiClient.getSessionGeneration()
 return createNativeVideoUpload({size,readAt(offset,length){if(!isCurrent()||!file.exists||file.size!==size||(modified!==undefined&&file.info().modificationTime!==modified))throw Error('VIDEO_UPLOAD_SOURCE_CHANGED');const h=file.open(FileMode.ReadOnly);try{h.offset=offset;return h.readBytes(length)}finally{h.close()}}},requestId,{current:isCurrent,action:async body=>{if(!isCurrent())throw Error('VIDEO_UPLOAD_CANCELLED');return apiClient.post<unknown>(VIDEO_UPLOAD_ENDPOINT,body,{authenticated:true,timeoutMs:30000})},putPart:async(url,bytes,signal)=>{if(!isCurrent())throw Error('VIDEO_UPLOAD_CANCELLED');const abort=new AbortController(),cancel=()=>abort.abort();signal.addEventListener('abort',cancel,{once:true});const deadline=setTimeout(cancel,115000);try{if(signal.aborted)cancel();const response=await expoFetch(url,{method:'PUT',body:bytes as Uint8Array<ArrayBuffer>,credentials:'omit',redirect:'error',signal:abort.signal});if(!response.ok)throw Error('VIDEO_UPLOAD_PART_FAILED')}finally{clearTimeout(deadline);signal.removeEventListener('abort',cancel)}}},onProgress,trim,coverTimeMs)
}
export async function readNativeVideoStatus(id:string){if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))throw Error('VIDEO_UPLOAD_INVALID_ASSET');return apiClient.get<unknown>(VIDEO_UPLOAD_ENDPOINT+'?asset='+encodeURIComponent(id),{authenticated:true,timeoutMs:8000})}

export async function cancelNativeVideo(id:string,current:()=>boolean){if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)||!current())return;await apiClient.post(VIDEO_UPLOAD_ENDPOINT,{action:'cancel',asset:id},{authenticated:true,timeoutMs:10000})}
