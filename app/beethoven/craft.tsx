import { useCallback,useEffect,useMemo,useRef,useState } from 'react'
import { useRouter } from 'expo-router'
import { Alert,ScrollView,Text,View,type DimensionValue } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'
import { GridCanvas } from '@/src/features/beethoven/GridCanvas'
import { StudioAction,StudioHeader,styles } from '@/src/features/beethoven/StudioCommunity'
import { useBeethovenSession } from '@/src/features/beethoven/session'
import { completedBeads,craftDisplay } from '@/src/features/beethoven/core/craft'
import { createDefaultLayerStack } from '@/src/features/beethoven/core/compat'
import { calculateMaterialList } from '@/src/features/beethoven/core/grid'
import { writeLocalBeethovenDraft } from '@/src/features/beethoven/core/local-draft'
import { saveBeethovenProject } from '@/src/features/beethoven/core/save-project'
import { EMPTY_CELL } from '@/src/features/beethoven/core/types'
import { getUserFacingErrorMessage } from '@/src/api/client'
export default function Craft(){
 const {colors}=useAppTheme(),router=useRouter(),{session,setSession,isCurrent,ownerId}=useBeethovenSession()
 const pattern=session?.data.pattern,initial=session?.data.completed||[]
 const [marked,setMarked]=useState<number[]>(()=>pattern?completedBeads(pattern,initial):[]),[color,setColor]=useState<number|null>(null),[mark,setMark]=useState(true),[pan,setPan]=useState(false),[busy,setBusy]=useState(false)
 const markedRef=useRef(new Set(marked)),stroke=useRef<Set<number>|null>(null),currentSession=useRef(session),lock=useRef(false),frame=useRef<number|null>(null),changed=useRef(false)
 useEffect(()=>()=>{if(frame.current!==null)cancelAnimationFrame(frame.current)},[])
 useEffect(()=>{currentSession.current=session},[session])
 const counts=useMemo(()=>{const found=new Map<number,number>();if(pattern)for(const i of marked){const c=pattern.cells[i];found.set(c,(found.get(c)||0)+1)}return found},[pattern,marked])
 const display=useMemo(()=>session?{...session.data,pattern:craftDisplay(session.data.pattern,marked,color),layers:createDefaultLayerStack()}:null,[session,marked,color])
 const materials=useMemo(()=>pattern?calculateMaterialList(pattern):null,[pattern])
 const persist=useCallback((values:readonly number[])=>{const s=currentSession.current;if(!s||!isCurrent())return;const next={...s,dirty:true,updatedAt:new Date().toISOString(),data:{...s.data,completed:completedBeads(s.data.pattern,values)}};currentSession.current=next;setSession(next);try{writeLocalBeethovenDraft(ownerId,next)}catch{/* in-memory state remains available */}},[setSession,isCurrent,ownerId])
 const start=()=>{stroke.current=new Set(markedRef.current);changed.current=false}
 const cell=(index:number)=>{if(!pattern||!isCurrent()||pan||lock.current||index<0||index>=pattern.cells.length||pattern.cells[index]===EMPTY_CELL||(color!==null&&pattern.cells[index]!==color))return
  const set=markedRef.current;if(set.has(index)===mark)return;if(mark)set.add(index);else set.delete(index);changed.current=true
  if(frame.current===null)frame.current=requestAnimationFrame(()=>{frame.current=null;if(isCurrent())setMarked([...markedRef.current])})}
 const finish=(cancelled:boolean)=>{if(frame.current!==null){cancelAnimationFrame(frame.current);frame.current=null}if(cancelled&&stroke.current)markedRef.current=stroke.current;const next=[...markedRef.current];setMarked(next);if(!cancelled&&changed.current)persist(next);stroke.current=null;changed.current=false}
 const save=async()=>{if(lock.current||!isCurrent()||!currentSession.current)return;const s=currentSession.current;lock.current=true;setBusy(true);try{const result=await saveBeethovenProject({projectId:s.id,title:s.title,description:s.description,physicalCoverImage:s.physicalCoverImage,data:{...s.data,completed:[...markedRef.current]},ownerId,current:isCurrent});if(isCurrent()){const next={...s,id:result.project.id,data:result.data,dirty:false,updatedAt:result.project.updatedAt};currentSession.current=next;setSession(next);writeLocalBeethovenDraft(ownerId,next);Alert.alert('已保存','制作进度已保存到云端。')}}catch(e){if(isCurrent())Alert.alert('保存失败',getUserFacingErrorMessage(e,'本机进度仍保留。'))}finally{lock.current=false;if(isCurrent())setBusy(false)}}
 if(!display||!materials)return <Screen><StudioHeader title="制作模式"/><StudioAction label="返回工作室" onPress={()=>router.replace('/beethoven')}/></Screen>
 const total=materials.totalBeads,progress=total?marked.length/total:0
 return <Screen><StudioHeader title="制作模式"/><View style={{paddingHorizontal:14,paddingVertical:8,gap:8}}><Text style={{color:colors.text,fontWeight:'700'}}>完成 {marked.length} / {total} 颗 · {Math.round(progress*1000)/10}%</Text><View style={{height:6,backgroundColor:colors.surfaceMuted,borderRadius:3}}><View style={{height:6,width:((progress*100)+'%') as DimensionValue,backgroundColor:colors.accent,borderRadius:3}}/></View><View style={styles.actions}><StudioAction label="标记完成" primary={mark&&!pan} disabled={busy} onPress={()=>{setPan(false);setMark(true)}}/><StudioAction label="取消标记" primary={!mark&&!pan} disabled={busy} onPress={()=>{setPan(false);setMark(false)}}/><StudioAction label="移动图纸" primary={pan} disabled={busy} onPress={()=>setPan(true)}/></View></View><View style={{flex:1,minHeight:120}}><GridCanvas data={display} tool={pan?'pan':'brush'} onStrokeStart={start} onCell={cell} onStrokeEnd={finish}/></View><View style={{padding:12,gap:8,borderTopWidth:1,borderColor:colors.border}}><Text style={{color:colors.textMuted,fontSize:12}}>选择色号后，仅该颜色可标记。双指缩放；已完成格使用灰色标记。</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:7}}><StudioAction label="全部颜色" primary={color===null} onPress={()=>setColor(null)}/>{materials.materials.map(m=><StudioAction key={m.index} label={m.code+' '+(counts.get(m.index)||0)+'/'+m.quantity} primary={color===m.index} onPress={()=>setColor(m.index)}/>)}</ScrollView><View style={styles.actions}><StudioAction primary label={busy?'保存中':'保存进度'} disabled={busy} onPress={()=>void save()}/><StudioAction label="退出制作模式" disabled={busy} onPress={()=>{persist([...markedRef.current]);router.back()}}/></View></View></Screen>
}
