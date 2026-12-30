export type ComposerMediaOrder={version:1;kinds:string}
export type ComposerVideoFields={imageUrls:string[];videoAssetIds?:string[];mediaOrder?:ComposerMediaOrder}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export type ComposerMediaRef={kind:'image';url:string}|{kind:'video';id:string}
/** Image URLs (including Live Photo markers) remain in their original type-specific array;
 * video IDs are independent and never supplied as an image URI. */
export function packComposerMedia(items:readonly ComposerMediaRef[],videoMode:boolean):ComposerVideoFields{
 const imageUrls:string[]=[],videoAssetIds:string[]=[],kinds:string[]=[]
 for(const item of items){if(item.kind==='image'){if(!item.url)throw Error('INVALID_COMPOSER_IMAGE');imageUrls.push(item.url);kinds.push('I')}else{if(!uuid.test(item.id)||videoAssetIds.includes(item.id))throw Error('INVALID_COMPOSER_VIDEO');videoAssetIds.push(item.id);kinds.push('V')}}
 if(imageUrls.length>9||videoAssetIds.length>3)throw Error('COMPOSER_MEDIA_LIMIT')
 if(videoAssetIds.length&&!videoMode)throw Error('NATIVE_VIDEO_DISABLED')
 return videoMode?{imageUrls,videoAssetIds,mediaOrder:{version:1,kinds:kinds.join('')}}:{imageUrls}
}
export function unpackComposerMedia(input:{imageUrls:string[];videoAssetIds?:string[];mediaOrder?:unknown}):ComposerMediaRef[]{
 const {imageUrls}=input,videoAssetIds=input.videoAssetIds??[];if(imageUrls.length>9||videoAssetIds.length>3||imageUrls.some(x=>typeof x!=='string'||!x)||videoAssetIds.some(x=>typeof x!=='string'||!uuid.test(x))||new Set(videoAssetIds).size!==videoAssetIds.length)throw Error('INVALID_COMPOSER_MEDIA')
 if(input.mediaOrder==null)return[...imageUrls.map(url=>({kind:'image' as const,url})),...videoAssetIds.map(id=>({kind:'video' as const,id}))]
 const order=input.mediaOrder as Partial<ComposerMediaOrder>;if(order.version!==1||typeof order.kinds!=='string'||order.kinds.length!==imageUrls.length+videoAssetIds.length||/[^IV]/.test(order.kinds)||[...order.kinds].filter(x=>x==='I').length!==imageUrls.length)throw Error('INVALID_COMPOSER_MEDIA_ORDER')
 let i=0,v=0;return [...order.kinds].map(k=>k==='I'?{kind:'image',url:imageUrls[i++]}:{kind:'video',id:videoAssetIds[v++]})
}
