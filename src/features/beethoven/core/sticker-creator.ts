export type StickerAsset={uri:string;mime:string;name:string;size:number;label:string}
const extensionToMime:Record<string,string>={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',apng:'image/apng'}
const staticMimes=['image/jpeg','image/png','image/webp']
export function validateStickerAsset(input:{uri:string;mime?:string|null;name?:string|null;size:number|null},cover=false):StickerAsset{
 const extension=input.name?.split('.').at(-1)?.toLowerCase()||input.uri.split('.').at(-1)?.toLowerCase()||''
 let mime=input.mime?.toLowerCase()||''
 if(mime==='image/jpg')mime='image/jpeg'
 if(!mime||mime==='application/octet-stream')mime=extensionToMime[extension]||''
 if(!input.uri.startsWith('file://')||!input.size||input.size>20*1024*1024||!([...staticMimes,...(cover?[]:['image/gif','image/apng'])]).includes(mime))throw Error(cover?'封面必须是20MB以内静态JPG、PNG或WebP图片':'请选择20MB以内支持的原始图片')
 const fallback=Object.keys(extensionToMime).find(k=>extensionToMime[k]===mime)||'png'
 const name=input.name?.replace(/[^A-Za-z0-9_.-]/g,'_').slice(-100)||'image.'+fallback
 return {uri:input.uri,mime,name,size:input.size,label:''}
}
