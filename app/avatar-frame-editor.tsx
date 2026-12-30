import { useCallback,useEffect,useLayoutEffect,useRef,useState } from 'react'
import { ActivityIndicator,Alert,Image,Modal,PanResponder,Pressable,ScrollView,StyleSheet,Text,TextInput,View } from 'react-native'
import { File,Paths } from 'expo-file-system'
import * as ImagePicker from 'expo-image-picker'
import { randomUUID } from 'expo-crypto'
import { useRouter } from 'expo-router'
import type { SkImage } from '@shopify/react-native-skia'
import { apiClient,getUserFacingErrorMessage } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { Avatar } from '@/src/components/Avatar'
import { useAppTheme } from '@/src/theme'
import { creatorWorkspaceApi } from '../src/features/avatar-creator/api'
import { emptyFrameDocument,type FrameDocument,type FrameLayer } from '../src/features/avatar-creator/frame-document'
import { hitFrameLayer,transformFrameLayer,reorderFrameLayer,within } from '../src/features/avatar-creator/frame-workspace-geometry'
import { decodeFrameImage,renderFramePng } from '../src/features/avatar-creator/frame-renderer'

type DraftLink={id:string;title:string;version:number;status:string}
type SaveIntent={projectId?:string;expectedVersion?:number;requestKey?:string;title:string;description:string;document:FrameDocument}
type SubmitIntent={projectId:string;expectedVersion:number;finalAssetId:string;copyrightDeclaration:string;aiDeclaration:string}
const clone=(doc:FrameDocument):FrameDocument=>JSON.parse(JSON.stringify(doc)) as FrameDocument
const maxAssetBytes=2*1024*1024
const statusText=(status:string)=>({NONE:'草稿',PENDING:'待審核',APPROVED:'已通過',REJECTED:'未通過'}[status]||status)
export default function AvatarCreatorScreen(){const auth=useAuth();return auth.user?<EditorAccount key={auth.user.id+':'+auth.sessionGeneration} ownerId={auth.user.id}/>:null}
function EditorAccount({ownerId}:{ownerId:string}){
  const router=useRouter(),{colors}=useAppTheme(),auth=useAuth()
  const [gen]=useState(()=>apiClient.getSessionGeneration()),mounted=useRef(true)
  const current=useCallback(()=>mounted.current&&apiClient.getSessionGeneration()===gen,[gen])
  const getService=useCallback(()=>creatorWorkspaceApi(ownerId,gen,current),[ownerId,gen,current])
  const images=useRef(new Map<string,SkImage>()),previewFile=useRef<File|null>(null)
  const [doc,setDoc]=useState<FrameDocument>(emptyFrameDocument),[selected,setSelected]=useState<string|null>(null)
  const [drafts,setDrafts]=useState<DraftLink[]>([]),[listPage,setListPage]=useState(1),[more,setMore]=useState(false)
  const [project,setProject]=useState<{id:string;version:number;status:string}|null>(null),[title,setTitle]=useState(''),[description,setDescription]=useState('')
  const [preview,setPreview]=useState<string|null>(null),[size,setSize]=useState(240),[error,setError]=useState(''),[note,setNote]=useState('')
  const [busy,setBusy]=useState(false),[dragEnabled,setDragEnabled]=useState(false),locked=useRef(false),[form,setForm]=useState(false),[ai,setAi]=useState(''),[copyright,setCopyright]=useState('')
  const [retrySave,setRetrySave]=useState(false),[retrySubmit,setRetrySubmit]=useState(false),[dirty,setDirty]=useState(false)
  const savedIntent=useRef<SaveIntent|null>(null),submissionIntent=useRef<SubmitIntent|null>(null),requestKey=useRef(randomUUID())
  const live=useRef({doc,selected,size,blocked:false,dragEnabled:false})
  useLayoutEffect(()=>{live.current={doc,selected,size,blocked:busy||retrySave||retrySubmit||form,dragEnabled}},[doc,selected,size,busy,retrySave,retrySubmit,form,dragEnabled])
  const cleanupPreview=useCallback(()=>{const f=previewFile.current;previewFile.current=null;try{if(f?.exists)f.delete()}catch{/* private cache cleanup best effort */}},[])
  const disposeAssets=useCallback(()=>{for(const image of images.current.values())image.dispose();images.current.clear()},[])
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;cleanupPreview();disposeAssets()}},[cleanupPreview,disposeAssets])
  const fail=useCallback((e:unknown)=>{if(current())setError(getUserFacingErrorMessage(e,'暫時無法完成操作，請重試'))},[current])
  const run=async(work:()=>Promise<void>)=>{if(locked.current||!current())return;locked.current=true;setBusy(true);setError('');setNote('');try{await work()}catch(e){fail(e)}finally{locked.current=false;if(current())setBusy(false)}}
  const refresh=useCallback(async(page=1)=>{const result=await getService().list(page);if(!current())return;setDrafts(old=>page===1?result.items:[...old,...result.items.filter(x=>!old.some(y=>y.id===x.id))]);setListPage(page);setMore(result.hasMore)},[getService,current])
  useEffect(()=>{void refresh().catch(fail)},[refresh,fail])
  useEffect(()=>{const retained=new Set(doc.layers.map(x=>x.assetId));for(const [id,image] of images.current)if(!retained.has(id)){image.dispose();images.current.delete(id)}
    const timer=setTimeout(()=>{if(!current())return;if(!doc.layers.length){setPreview(null);cleanupPreview();return}let next:File|null=null
      try{const bytes=renderFramePng(doc,images.current,256);next=new File(Paths.cache,'avatar-frame-preview-'+randomUUID()+'.png');next.create({intermediates:true,overwrite:false});next.write(bytes)
        if(!current()){next.delete();return}
        cleanupPreview();previewFile.current=next;setPreview(next.uri)
      }catch(e){try{if(next?.exists)next.delete()}catch{/* noop */}fail(e)}
    },100);return()=>clearTimeout(timer)
  },[doc,current,cleanupPreview,fail])
  const update=(f:(d:FrameDocument)=>FrameDocument)=>{if(live.current.blocked)return;setDoc(f);setDirty(true)}
  const layer=doc.layers.find(x=>x.id===selected)
  const changeLayer=(patch:Partial<FrameLayer>,allowLocked=false)=>{if(!layer||layer.locked&&!allowLocked)return;update(d=>({...d,layers:d.layers.map(x=>x.id===layer.id?{...x,...patch}:x)}))}
  const startFresh=()=>{if(locked.current||retrySave||retrySubmit)return;const reset=()=>{disposeAssets();cleanupPreview();setPreview(null);setDoc(emptyFrameDocument());setSelected(null);setProject(null);setTitle('');setDescription('');setAi('');setCopyright('');setDirty(false);setForm(false);requestKey.current=randomUUID();setError('');setNote('')}
    if(dirty)Alert.alert('尚未保存','放棄目前未保存的修改？',[{text:'保留',style:'cancel'},{text:'新建',onPress:()=>{if(current()&&!locked.current)reset()}}]);else reset()}
  const openDraft=(id:string)=>{if(retrySave||retrySubmit)return;const open=()=>void run(async()=>{const draft=await getService().detail(id);const next=new Map<string,SkImage>();try{for(const assetId of new Set(draft.document.layers.map(x=>x.assetId))){if(!current())throw Error('帳號已切換');const bytes=await getService().readAsset(assetId);next.set(assetId,decodeFrameImage(bytes))}
        if(!current())throw Error('帳號已切換');disposeAssets();images.current=next;setDoc(draft.document);setProject({id:draft.id,version:draft.version,status:draft.status});setSelected(draft.document.layers.at(-1)?.id??null);setTitle(draft.title);setDescription(draft.description);setDirty(false);setForm(false);setAi('');setCopyright('');setNote('草稿已載入')
      }catch(e){for(const image of next.values())image.dispose();throw e}})
    if(dirty)Alert.alert('尚未保存','切換草稿會放棄目前未保存的修改。',[{text:'取消',style:'cancel'},{text:'切換',onPress:()=>{if(current())open()}}]);else open()}
  const pick=(kind:'BODY'|'DECORATION')=>void run(async()=>{
    const selection=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:false,allowsMultipleSelection:false,quality:1})
    if(!current()||selection.canceled||!selection.assets[0])return
    const file=new File(selection.assets[0].uri)
    if(!file.exists||!file.size||file.size>maxAssetBytes)throw Error('素材需為 2MB 以內的原始圖片')
    const bytes=await file.bytes();if(!current())return
    const image=decodeFrameImage(bytes)
    try{const asset=await getService().upload(file,kind==='BODY'?'ORIGINAL':'DECORATION');if(!current())return
      images.current.set(asset.id,image)
      const added:FrameLayer={id:randomUUID(),assetId:asset.id,kind,name:kind==='BODY'?'主圖':'裝飾',x:512,y:512,scale:kind==='BODY'?1:.35,rotation:0,opacity:1,visible:true,locked:false}
      setDoc(old=>({...old,layers:kind==='BODY'?[added,...old.layers.filter(x=>x.kind!=='BODY')]:[...old.layers,added]}));setSelected(added.id);setDirty(true)
    }finally{if(![...images.current.values()].includes(image))image.dispose()}
  })
  const saveCore=async()=>{
    if(!title.trim()||!doc.layers.length)throw Error('請填寫名稱並加入素材')
    if(project&&!dirty&&!savedIntent.current)return {...project,title,description,document:clone(doc)}
    if(!savedIntent.current)savedIntent.current={...(project?{projectId:project.id,expectedVersion:project.version}:{requestKey:requestKey.current}),title,description,document:clone(doc)}
    setRetrySave(true)
    try{const result=await getService().save(savedIntent.current);if(!current())throw Error('帳號已切換');savedIntent.current=null;setRetrySave(false);setProject({id:result.id,version:result.version,status:result.status});setDirty(false);return result}
    catch(e){if(e instanceof Error&&'status' in e&&[400,403,404,409,413].includes(Number((e as {status:unknown}).status))){savedIntent.current=null;setRetrySave(false)}throw e}
  }
  const save=()=>void run(async()=>{await saveCore();if(current()){setNote('草稿已保存');await refresh().catch(()=>{})}})
  const doSubmit=()=>void run(async()=>{
    if(!submissionIntent.current){
      if(!copyright.trim()||!['是','否'].includes(ai.trim()))throw Error('請確認版權及 AI 使用聲明')
      const saved=await saveCore();if(!current())return
      const bytes=renderFramePng(saved.document,images.current,1024);if(bytes.length>maxAssetBytes)throw Error('輸出超過 2MB，請縮減素材複雜度，原稿仍保留')
      const file=new File(Paths.cache,'avatar-frame-final-'+randomUUID()+'.png')
      let assetId:string
      try{file.create({intermediates:true,overwrite:false});file.write(bytes);const asset=await getService().upload(file,'FINAL');assetId=asset.id}finally{try{if(file.exists)file.delete()}catch{/* private cache cleanup */}}
      if(!current())return
      submissionIntent.current={projectId:saved.id,expectedVersion:saved.version,finalAssetId:assetId,copyrightDeclaration:copyright,aiDeclaration:ai.trim()}
    }
    setRetrySubmit(true)
    try{const submitted=await getService().submit(submissionIntent.current);if(!current())return;setProject({id:submissionIntent.current.projectId,version:submitted.version,status:submitted.status});submissionIntent.current=null;setRetrySubmit(false);setForm(false);setDirty(false);setNote('投稿已提交，等待審核');await refresh().catch(()=>{})}
    catch(e){if(e instanceof Error&&'status' in e&&[400,403,404,409,413].includes(Number((e as {status:unknown}).status))){submissionIntent.current=null;setRetrySubmit(false)}throw e}
  })
  const panStart=useRef<{layer:FrameLayer;start:{x:number;y:number};scale:number}|null>(null)
  const [panHandlers,setPanHandlers]=useState<ReturnType<typeof PanResponder.create>["panHandlers"]|null>(null)
  useLayoutEffect(()=>{const pan=PanResponder.create({onStartShouldSetPanResponder:()=>live.current.dragEnabled&&!live.current.blocked,onMoveShouldSetPanResponder:()=>live.current.dragEnabled&&!live.current.blocked,onPanResponderGrant:e=>{
    const d=live.current,scale=1024/Math.max(d.size,1),point={x:e.nativeEvent.locationX*scale,y:e.nativeEvent.locationY*scale}
    const dimensions=new Map([...images.current].map(([k,v])=>[k,{width:v.width(),height:v.height()}]))
    const target=hitFrameLayer(d.doc.layers,dimensions,d.doc.mode,point);panStart.current=target?{layer:target,start:point,scale}:null;if(target)setSelected(target.id)
  },onPanResponderMove:(_,gesture)=>{const start=panStart.current;if(!start||live.current.blocked)return;const patch=transformFrameLayer(start.layer,'move',start.start,{x:start.start.x+gesture.dx*start.scale,y:start.start.y+gesture.dy*start.scale},8);setDoc(d=>({...d,layers:d.layers.map(x=>x.id===start.layer.id?{...x,...patch}:x)}));setDirty(true)},onPanResponderRelease:()=>{panStart.current=null},onPanResponderTerminate:()=>{panStart.current=null}});setPanHandlers(pan.panHandlers)},[])
  const disable=busy||retrySave||retrySubmit||form
  const canSubmit=!!doc.layers.length&&!!title.trim()&&(dirty||!project||project.status==='NONE')
  const moveOrder=(delta:number)=>{if(!layer)return;const index=doc.layers.findIndex(x=>x.id===layer.id),target=doc.layers[index+delta];if(target)update(d=>({...d,layers:reorderFrameLayer(d.layers,layer.id,target.id)}))}
  const leave=()=>{if(retrySave||retrySubmit){Alert.alert('請先確認結果','網絡中斷後可重試原本操作，避免丟失投稿結果。');return}if(dirty)Alert.alert('尚未保存','離開會放棄未保存修改。',[{text:'留在此頁',style:'cancel'},{text:'離開',onPress:()=>router.back()}]);else router.back()}
  return <Screen><View style={[styles.header,{borderColor:colors.border}]}>{<EditorButton label={'‹'} onPress={leave} disabled={busy}/>}<Text style={{flex:1,textAlign:'center',fontWeight:'700',fontSize:16,color:colors.text}}>头像框创作</Text>{<EditorButton label={'新建'} onPress={startFresh} disabled={disable}/>}</View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:12,gap:10}}>
      {error?<Text style={{color:colors.danger,fontSize:13}}>{error}</Text>:null}{note?<Text style={{color:colors.accent,fontSize:13}}>{note}</Text>:null}
      <View style={[styles.panel,{borderColor:colors.border,backgroundColor:colors.surface}]}><View style={styles.line}><Text style={{flex:1,color:colors.text,fontWeight:'700'}}>我的云端草稿</Text>{<EditorButton label={'刷新'} onPress={()=>void run(async()=>refresh())} disabled={busy}/>}</View>{drafts.map(d=><Pressable key={d.id} accessibilityRole="button" disabled={disable} onPress={()=>openDraft(d.id)} style={[styles.line,{minHeight:42,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:colors.border}]}><Text numberOfLines={1} style={{flex:1,color:colors.text}}>{d.title}</Text><Text style={{color:colors.textMuted,fontSize:12}}>{statusText(d.status)}</Text></Pressable>)}{more?<EditorButton label={'下一頁'} onPress={()=>void run(async()=>refresh(listPage+1))} disabled={busy}/>:null}</View>
      <TextInput accessibilityLabel="作品名稱" value={title} onChangeText={v=>{setTitle(v);setDirty(true)}} editable={!disable} placeholder="作品名称" placeholderTextColor={colors.textMuted} maxLength={80} style={[styles.input,{borderColor:colors.border,color:colors.text}]}/>
      <TextInput accessibilityLabel="作品介紹" value={description} onChangeText={v=>{setDescription(v);setDirty(true)}} editable={!disable} placeholder="作品介绍（选填）" placeholderTextColor={colors.textMuted} maxLength={500} multiline style={[styles.input,{borderColor:colors.border,color:colors.text,minHeight:60}]}/>
      <View style={styles.line}>{<EditorButton label={'自由 PNG'} onPress={()=>update(d=>({...d,mode:'FREE_PNG',cropEnabled:false}))} disabled={disable||doc.mode==='FREE_PNG'}/>}{<EditorButton label={'自动圆环'} onPress={()=>update(d=>({...d,mode:'AUTO_CROP',cropEnabled:true}))} disabled={disable||doc.mode==='AUTO_CROP'}/>}{<EditorButton label={'主图'} onPress={()=>pick('BODY')} disabled={disable}/>}{<EditorButton label={'装饰'} onPress={()=>pick('DECORATION')} disabled={disable}/>}</View>
      <View style={[styles.canvas,{borderColor:colors.border,backgroundColor:colors.background}]} onLayout={e=>setSize(e.nativeEvent.layout.width)}><Avatar size={size*.8} label={auth.user?.nickname||'预览'} uri={auth.user?.avatarUrl}/>{preview&&doc.layers.length>0?<View pointerEvents="none" style={StyleSheet.absoluteFill}><Image source={{uri:preview}} style={StyleSheet.absoluteFill} resizeMode="contain"/></View>:null}<View pointerEvents={dragEnabled?'auto':'none'} {...(panHandlers??{})} style={StyleSheet.absoluteFill}/></View><View style={styles.line}>{<EditorButton label={dragEnabled?'完成拖动':'拖动图层'} onPress={()=>setDragEnabled(v=>!v)} disabled={disable||!doc.layers.length}/>}<Text style={{color:colors.textMuted,fontSize:12}}>{dragEnabled?'拖动预览区移动图层':'默认可自由滚动页面'}</Text></View>
      {doc.mode==='AUTO_CROP'?<View style={styles.line}><Text style={{flex:1,color:colors.text}}>圆环宽度：{doc.ringThickness.toFixed(0)}</Text>{<EditorButton label={'−'} onPress={()=>update(d=>({...d,ringThickness:within(d.ringThickness-4,1,102.4)}))} disabled={disable}/>}{<EditorButton label={'+'} onPress={()=>update(d=>({...d,ringThickness:within(d.ringThickness+4,1,102.4)}))} disabled={disable}/>}{<EditorButton label={doc.cropEnabled?'取消裁切':'应用裁切'} onPress={()=>update(d=>({...d,cropEnabled:!d.cropEnabled}))} disabled={disable}/>}</View>:null}
      <View style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}>{doc.layers.map(x=><Pressable key={x.id} onPress={()=>setSelected(x.id)} accessibilityRole="button" disabled={disable} style={[styles.line,{minHeight:39,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:colors.border}]}><Text style={{flex:1,color:x.id===selected?colors.accent:colors.text}}>{x.name} · {x.visible?'显示':'隐藏'}{x.locked?' · 锁定':''}</Text><Text style={{color:colors.textMuted,fontSize:12}}>{x.id===selected?'已选':''}</Text></Pressable>)}{layer?<>{<EditorAdjust name={'横向'} value={layer.x.toFixed(0)} minus={()=>changeLayer({x:within(layer.x-8,-4096,5120)})} plus={()=>changeLayer({x:within(layer.x+8,-4096,5120)})} disabled={disable||!layer||layer.locked}/>}{<EditorAdjust name={'纵向'} value={layer.y.toFixed(0)} minus={()=>changeLayer({y:within(layer.y-8,-4096,5120)})} plus={()=>changeLayer({y:within(layer.y+8,-4096,5120)})} disabled={disable||!layer||layer.locked}/>}{<EditorAdjust name={'缩放'} value={layer.scale.toFixed(2)} minus={()=>changeLayer({scale:within(layer.scale-.05,.01,16)})} plus={()=>changeLayer({scale:within(layer.scale+.05,.01,16)})} disabled={disable||!layer||layer.locked}/>}{<EditorAdjust name={'旋转'} value={layer.rotation.toFixed(0)+'°'} minus={()=>changeLayer({rotation:within(layer.rotation-5,-36000,36000)})} plus={()=>changeLayer({rotation:within(layer.rotation+5,-36000,36000)})} disabled={disable||!layer||layer.locked}/>}{<EditorAdjust name={'透明度'} value={Math.round(layer.opacity*100)+'%'} minus={()=>changeLayer({opacity:within(layer.opacity-.05,0,1)})} plus={()=>changeLayer({opacity:within(layer.opacity+.05,0,1)})} disabled={disable||!layer||layer.locked}/>}
      <View style={styles.line}>{<EditorButton label={'下移'} onPress={()=>moveOrder(-1)} disabled={disable||layer.locked}/>}{<EditorButton label={'上移'} onPress={()=>moveOrder(1)} disabled={disable||layer.locked}/>}{<EditorButton label={layer.visible?'隐藏':'显示'} onPress={()=>changeLayer({visible:!layer.visible})} disabled={disable||layer.locked}/>}{<EditorButton label={layer.locked?'解锁':'锁定'} onPress={()=>changeLayer({locked:!layer.locked},true)} disabled={disable}/>}{<EditorButton label={'删除'} onPress={()=>{update(d=>({...d,layers:d.layers.filter(x=>x.id!==layer.id)}));setSelected(null)}} disabled={disable||layer.locked}/>}</View></>:<Text style={{color:colors.textMuted}}>选择图层进行编辑</Text>}</View>
      {busy?<ActivityIndicator color={colors.accent}/>:null}
      <View style={styles.line}>{<EditorButton label={retrySave?'重试原保存':'保存草稿'} onPress={save} disabled={busy||form||!doc.layers.length||!title.trim()||retrySubmit}/>}{<EditorButton label={'确认投稿'} onPress={()=>setForm(true)} disabled={disable||!canSubmit}/>}</View><Modal visible={form} transparent animationType="fade" onRequestClose={()=>{if(!busy&&!retrySubmit&&!retrySave)setForm(false)}}><View style={{flex:1,justifyContent:'center',padding:16,backgroundColor:'rgba(0,0,0,.55)'}}><ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:'85%'}} contentContainerStyle={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={{color:colors.text,fontWeight:'700'}}>投稿前，请确认以下事项</Text>{error?<Text style={{color:colors.danger,fontSize:13}}>{error}</Text>:null}{busy?<ActivityIndicator color={colors.accent}/>:null}<Text style={{color:colors.textMuted,fontSize:13}}>欢迎原创设计，也不排斥AI辅助创作。少量使用AI进行辅助、优化或素材处理均可接受。但如果作品完全依赖AI生成，缺少个人设计及创作加工，可能较难通过审核。我们更看重作品的质量、创意、完成度及实际视觉效果，不会仅因为使用AI而拒绝作品。</Text><Text style={{color:colors.text}}>本次投稿是否使用AI参与创作？</Text><TextInput accessibilityLabel="AI创作声明" value={ai} onChangeText={setAi} editable={!busy&&!retrySubmit&&!retrySave} placeholder="请输入：是 / 否" placeholderTextColor={colors.textMuted} style={[styles.input,{color:colors.text,borderColor:colors.border}]}/><Text style={{color:colors.textMuted,fontSize:12}}>选择「是」不代表作品会被拒绝，仅用于帮助审核人员了解创作情况。</Text><TextInput accessibilityLabel="版权声明" value={copyright} onChangeText={setCopyright} editable={!busy&&!retrySubmit&&!retrySave} placeholder="填写版权声明" placeholderTextColor={colors.textMuted} maxLength={1000} multiline style={[styles.input,{color:colors.text,borderColor:colors.border}]}/><View style={styles.line}>{<EditorButton label={'返回修改'} onPress={()=>setForm(false)} disabled={busy||retrySubmit||retrySave}/>}{<EditorButton label={retrySubmit||retrySave?'重试原投稿':'确认并提交'} onPress={doSubmit} disabled={busy||!['是','否'].includes(ai.trim())||!copyright.trim()}/>}</View></ScrollView></View></Modal>
    </ScrollView></Screen>
}
function EditorButton({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){
  const {colors}=useAppTheme();return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button,{borderColor:colors.border,backgroundColor:colors.surface,opacity:disabled?.45:1}]}><Text style={{fontSize:13,fontWeight:'600',color:colors.accent}}>{label}</Text></Pressable>
}
function EditorAdjust({name,value,minus,plus,disabled}:{name:string;value:string;minus:()=>void;plus:()=>void;disabled:boolean}){
  const {colors}=useAppTheme();return <View style={styles.line}><Text style={{flex:1,color:colors.textMuted,fontSize:13}}>{name}</Text><EditorButton label="−" onPress={minus} disabled={disabled}/><Text style={{minWidth:52,textAlign:'center',color:colors.text}}>{value}</Text><EditorButton label="+" onPress={plus} disabled={disabled}/></View>
}
const styles=StyleSheet.create({header:{height:52,paddingHorizontal:8,borderBottomWidth:StyleSheet.hairlineWidth,flexDirection:'row',alignItems:'center'},line:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'},button:{minHeight:40,borderWidth:StyleSheet.hairlineWidth,borderRadius:7,paddingHorizontal:10,justifyContent:'center',alignItems:'center'},panel:{padding:10,gap:8,borderRadius:8,borderWidth:StyleSheet.hairlineWidth},input:{minHeight:42,borderWidth:StyleSheet.hairlineWidth,borderRadius:7,paddingHorizontal:10,paddingVertical:8},canvas:{width:'100%',aspectRatio:1,borderRadius:8,borderWidth:StyleSheet.hairlineWidth,alignItems:'center',justifyContent:'center',overflow:'hidden'}})