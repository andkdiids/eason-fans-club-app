import { beethovenProjectApi } from './project-api'
import { exportPatternThumbnailDataUrl, referenceLayerFromStack } from './renderer'
import { uploadReferenceToExistingUploader } from './reference-upload'
import { requireStudioSession } from './studio-ownership'
import type { BeadProjectData } from './types'
export async function saveBeethovenProject(input:{projectId:string;ownerId:string|null;title:string;description?:string|null;physicalCoverImage?:string|null;data:BeadProjectData;current:()=>boolean}){
 requireStudioSession(input.current)
 let data=input.data
 const reference=referenceLayerFromStack(data.layers)
 if(reference?.imageUrl&&/^(file|content):\/\//i.test(reference.imageUrl)){
  const remoteUrl=await uploadReferenceToExistingUploader(reference.imageUrl,input.ownerId,input.current);requireStudioSession(input.current)
  data={...data,layers:{...data.layers,layers:data.layers.layers.map(layer=>layer.kind==='reference-image'?{...layer,imageUrl:remoteUrl}:layer)}}
 }
 let thumbnailUrl:string|undefined;try{thumbnailUrl=exportPatternThumbnailDataUrl(data.pattern)}catch{}
 requireStudioSession(input.current)
 const result=await beethovenProjectApi.save({projectId:input.projectId,title:input.title||'未命名作品',description:input.description,physicalCoverImage:input.physicalCoverImage,data,thumbnailUrl});requireStudioSession(input.current)
 if(result.ok!==true||result.project?.id!==input.projectId)throw Error('云端保存结果尚未确认。')
 return {project:result.project,data}
}
