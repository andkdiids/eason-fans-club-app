import { File, Paths } from 'expo-file-system'
import { decodeOwnedStudioDraft,ownedStudioDraftName,type StudioDraft } from './studio-ownership'
import { normalizeBeadProjectData } from './compat'
export type LocalBeethovenDraft=StudioDraft
const legacyName='beethoven-draft-v1.json'
function ownerFile(ownerId:string|null){const filename=ownedStudioDraftName(ownerId);return filename?new File(Paths.document,filename):null}
/** Legacy drafts are preserved, never assigned to an unverified owner or displayed to another account. */
export function hasUnassignedLegacyBeethovenDraft(){return new File(Paths.document,legacyName).exists}
export async function readLocalBeethovenDraft(ownerId:string|null):Promise<LocalBeethovenDraft|null>{
 const file=ownerFile(ownerId);if(!file?.exists||!ownerId)return null
 try{const draft=decodeOwnedStudioDraft(JSON.parse(await file.text()),ownerId);if(!draft)return null;const data=normalizeBeadProjectData(draft.data);return data?{...draft,data}:null}catch{return null}
}
export function writeLocalBeethovenDraft(ownerId:string|null,draft:LocalBeethovenDraft){const file=ownerFile(ownerId);if(!file||!ownerId)throw Error('账号身份未确认，无法保存本地草稿。');file.create({intermediates:true,overwrite:true});file.write(JSON.stringify({...draft,ownerId,version:2}))}
export function clearLocalBeethovenDraft(ownerId:string|null){const file=ownerFile(ownerId);if(file?.exists)file.delete()}
