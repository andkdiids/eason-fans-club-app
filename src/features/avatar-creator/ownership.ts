const identifier=/^[A-Za-z0-9_-]{1,191}$/
export function validFrameId(value:unknown):value is string{return typeof value==='string'&&identifier.test(value)}
export function privateFrameAssetUrl(baseValue:string|null,id:unknown){
  if(!baseValue||!validFrameId(id))return null
  try{
    const base=new URL(baseValue)
    if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)return null
    return new URL('/api/studio/frame-assets/'+id,base.origin).toString()
  }catch{return null}
}
export function assertCreatorSession(current:()=>boolean){if(!current())throw Error('帳號已切換，請重新進入創作工具')}