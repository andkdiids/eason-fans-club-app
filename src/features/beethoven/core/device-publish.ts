import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { randomUUID } from 'expo-crypto'
import { apiClient } from '@/src/api/client'
import { env } from '@/src/config/env'
import { createStudioPdf,publicStudioUrl } from './print-pdf'
import { Skia } from '@shopify/react-native-skia'
import { exportPrintableImage } from './print-image'
import { savePngToPhotoLibrary } from './device-export'
import { requireStudioSession } from './studio-ownership'
import type { BeadPatternGrid } from './types'
export async function shareStudioPdf(pattern:BeadPatternGrid,title:string,current:()=>boolean,projectId?:string){
 requireStudioSession(current)
 const file=new File(Paths.cache,'beethoven-print-'+randomUUID()+'.pdf')
 try{file.create({intermediates:true,overwrite:false});file.write(createStudioPdf(pattern,title,projectId?publicStudioUrl(projectId):undefined));requireStudioSession(current);if(!(await Sharing.isAvailableAsync()))throw Error('设备暂不支持文件分享');requireStudioSession(current);await Sharing.shareAsync(file.uri,{mimeType:'application/pdf',dialogTitle:'导出拼豆图纸 PDF',UTI:'com.adobe.pdf'})}finally{try{if(file.exists)file.delete()}catch{/* temporary file cleanup */}}
}
export function trustedStudioMedia(raw:unknown){
 if(typeof raw!=='string'||!env.apiBaseUrl)return null
 try{const u=new URL(raw,env.apiBaseUrl);if(u.protocol!=='https:'||u.username||u.password||u.hash)return null;if(!['ecfc.fans','www.ecfc.fans','media.ecfc.fans','ecfc-1306412725.cos.ap-guangzhou.myqcloud.com'].includes(u.hostname))return null;return u.toString()}catch{return null}
}
export async function uploadPhysicalCover(uri:string,current:()=>boolean){
 requireStudioSession(current)
 if(!uri.startsWith('file://'))throw Error('请选择本机成品图片')
 const file=new File(uri);if(!file.exists||!file.size||file.size>8*1024*1024)throw Error('实物封面不能超过 8MB')
 const form=new FormData();form.append('file',file,file.name)
 requireStudioSession(current)
 const result=await apiClient.post<{ok:boolean;url:string;mimeType:string;width:number;height:number}>('/api/uploads/studio-physical-cover',form,{authenticated:true,timeoutMs:45_000})
 requireStudioSession(current)
 const url=trustedStudioMedia(result.url)
 if(!result.ok||!url||result.mimeType!=='image/webp'||!result.width||!result.height)throw Error('实物封面上传结果无效')
 return url
}
export async function shareStudioPoster(projectId:string,current:()=>boolean){
 requireStudioSession(current)
 const canonical=publicStudioUrl(projectId)
 const r=await apiClient.get<{url:string;mimeType:string;width:number;height:number}>('/api/studio/projects/'+encodeURIComponent(projectId)+'/share-card',{authenticated:true,timeoutMs:60_000})
 requireStudioSession(current)
 const url=trustedStudioMedia(r.url)
 if(!url||r.mimeType!=='image/png'||!Number.isSafeInteger(r.width)||!Number.isSafeInteger(r.height)||r.width<=0||r.height<=0||r.width*r.height>25_000_000)throw Error('分享海报暂时不可用')
 const file=new File(Paths.cache,'beethoven-poster-'+randomUUID()+'.png')
 try{await File.downloadFileAsync(url,file,{idempotent:false});requireStudioSession(current);if(!file.exists||!file.size||file.size>20*1024*1024)throw Error('海报文件无效');if(!(await Sharing.isAvailableAsync()))throw Error('当前设备暂不支持分享');requireStudioSession(current);await Sharing.shareAsync(file.uri,{mimeType:'image/png',dialogTitle:canonical,UTI:'public.png'})}finally{try{if(file.exists)file.delete()}catch{/* cleanup */}}
}
export async function saveStudioPrintImage(pattern:BeadPatternGrid,title:string,current:()=>boolean,projectId?:string,physicalCover?:string|null){
 requireStudioSession(current)
 let coverFile:File|null=null,coverImage:ReturnType<typeof Skia.Image.MakeImageFromEncoded>=null
 let output:File|null=null
 try{
  if(physicalCover){const url=trustedStudioMedia(physicalCover);if(!url)throw Error('实物封面地址无效');coverFile=new File(Paths.cache,'beethoven-cover-'+randomUUID()+'.webp');await File.downloadFileAsync(url,coverFile,{idempotent:false});requireStudioSession(current);if(!coverFile.size||coverFile.size>12*1024*1024)throw Error('实物封面不可读取');const encoded=Skia.Data.fromBytes(await coverFile.bytes());try{coverImage=Skia.Image.MakeImageFromEncoded(encoded)}finally{encoded.dispose()}if(!coverImage)throw Error('实物封面无法解码')}
  const result=exportPrintableImage(pattern,title,projectId?publicStudioUrl(projectId):undefined,coverImage)
  output=new File(result.uri);requireStudioSession(current);await savePngToPhotoLibrary(result.uri);requireStudioSession(current);return result
 }finally{coverImage?.dispose();try{if(coverFile?.exists)coverFile.delete();if(output?.exists)output.delete()}catch{/* cleanup */}}
}