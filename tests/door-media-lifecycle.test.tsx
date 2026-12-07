import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import React from 'react'
import ts from 'typescript'
import * as policy from '../src/lib/door-playback-policy'
import * as rules from '../src/lib/anywhere-door'
const require=createRequire(import.meta.url)
type Node={props:Record<string,unknown>;findAllByType(type:string):Node[]}
const renderer=require('react-test-renderer') as {act(fn:()=>void|Promise<void>):Promise<void>;create(e:React.ReactElement):{root:Node;unmount():void}}
;(globalThis as typeof globalThis&{IS_REACT_ACT_ENVIRONMENT:boolean}).IS_REACT_ACT_ENVIRONMENT=true
test('actual media/provider preload paused, switch exclusively, pause offscreen/background and release safely',async()=>{
 const players:Player[]=[],events=new Map<string,Set<(state:string)=>void>>()
 let unsafeCalls=0,maximumPlaying=0,y=0,scroll:()=>void=()=>{}
 class Player {
  status='readyToPlay';playing=false;currentTime=0;duration=3;bufferedPosition=5;videoTrack={size:{width:1280,height:720}};released=false
  staysActiveInBackground=false;audioMixingMode='';bufferOptions={};private silent=true
  listeners=new Map<string,Set<(e:Record<string,unknown>)=>void>>()
  constructor(readonly source:{uri:string;useCaching:boolean}){players.push(this)}
  get muted(){return this.silent}set muted(v:boolean){this.silent=v;this.emit('mutedChange',{muted:v})}
  emit(name:string,event:Record<string,unknown>){this.listeners.get(name)?.forEach(fn=>fn(event))}
  safe(){if(this.released){unsafeCalls++;throw Error('released player accessed')}}
  play(){this.safe();this.playing=true;maximumPlaying=Math.max(maximumPlaying,players.filter(p=>p.playing&&!p.released).length);this.emit('playingChange',{isPlaying:true})}
  pause(){this.safe();this.playing=false;this.emit('playingChange',{isPlaying:false})}
  addListener(name:string,fn:(e:Record<string,unknown>)=>void){const list=this.listeners.get(name)||new Set();list.add(fn);this.listeners.set(name,list);return{remove:()=>list.delete(fn)}}
 }
 const View=React.forwardRef<unknown,Record<string,unknown>>((props,ref)=>{React.useImperativeHandle(ref,()=>({measureInWindow:(cb:(x:number,y:number,w:number,h:number)=>void)=>cb(0,y,390,220)}));return React.createElement('View',props,props.children as React.ReactNode)})
 View.displayName='MeasuredNativeView'
 const modules:Record<string,unknown>={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{View,Text:'Text',Image:'Image',Pressable:'Pressable',ActivityIndicator:'Spinner',useWindowDimensions:()=>({width:390,height:844}),AppState:{currentState:'active',addEventListener:(name:string,fn:(s:string)=>void)=>{const group=events.get(name)||new Set();group.add(fn);events.set(name,group);return{remove:()=>group.delete(fn)}}}},'expo-device':{totalMemory:8*1024**3},'expo-file-system':{Paths:{availableDiskSpace:20*1024**3}},'expo-router':{useFocusEffect:(fn:()=>void|(()=>void))=>React.useEffect(fn,[fn])},'@/src/theme':{useAppTheme:()=>({colors:{text:'#111',textMuted:'#777',accent:'#36a',background:'#eee'}})},'@/src/config/env':{env:{apiBaseUrl:'https://ecfc.fans'}},'@/src/lib/anywhere-door':rules,'@/src/lib/door-playback-policy':policy,'./DoorIcons':{DoorIcon:'DoorIcon'},'expo-video':{getCurrentVideoCacheSize:()=>4096,VideoView:'VideoView',useVideoPlayer:(source:{uri:string;useCaching:boolean},setup:(p:Player)=>void)=>{const [p]=React.useState(()=>{const p=new Player(source);setup(p);return p});React.useEffect(()=>()=>{p.playing=false;p.released=true},[p]);return p}}}
 function load(file:string){const module={exports:{}};const code=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;runInNewContext(code,{module,exports:module.exports,require:(id:string)=>{if(!(id in modules))throw Error('Unexpected import '+id);return modules[id]},console,__DEV__:false,setTimeout,clearTimeout});return module.exports}
 const playback=load('src/components/anywhere-door/DoorPlayback.tsx') as {DoorPlaybackProvider:React.ComponentType<React.PropsWithChildren>;useDoorPlayback:()=>{scrolled:()=>void}}
 modules['./DoorPlayback']=playback
 const {DoorMedia}=load('src/components/anywhere-door/DoorMediaView.tsx') as {DoorMedia:React.ComponentType<{media:rules.DoorMedia[]}>}
 function Capture(){scroll=playback.useDoorPlayback().scrolled;return null}
 let view!:ReturnType<typeof renderer.create>
 await renderer.act(()=>{view=renderer.create(React.createElement(playback.DoorPlaybackProvider,null,React.createElement(Capture),...[1,2].map(i=>React.createElement(DoorMedia,{key:i,media:[{id:'m'+i,type:'VIDEO',url:'/video'+i+'.mp4',thumbnailUrl:null,width:1280,height:720}]}))))})
 assert.equal(players.length,2);assert.ok(players.every(p=>p.source.useCaching&&!p.playing));assert.ok(players.every(p=>p.bufferOptions&&p.muted))
  assert.ok(view.root.findAllByType('Text').some(n=>n.props.children==='正在准备视频首帧…'))
  await renderer.act(()=>{(view.root.findAllByType('VideoView')[0].props.onFirstFrameRender as ()=>void)()})
 const play=()=>view.root.findAllByType('Pressable').filter(n=>n.props.accessibilityLabel==='播放视频')
 await renderer.act(()=>{(play()[0].props.onPress as ()=>void)()});assert.equal(players[0].playing,true)
  await renderer.act(()=>{players[0].currentTime=3;players[0].playing=false;players[0].emit('playingChange',{isPlaying:false})})
  await renderer.act(()=>{(play()[0].props.onPress as ()=>void)()});assert.equal(players[0].currentTime,0);assert.equal(players[0].playing,true)
 await renderer.act(()=>{(play()[0].props.onPress as ()=>void)()});assert.equal(players[0].playing,false);assert.equal(players[1].playing,true)
 await renderer.act(()=>{(play()[0].props.onPress as ()=>void)()});assert.equal(players[0].playing,true);assert.equal(players[1].playing,false);assert.equal(maximumPlaying,1)
 await renderer.act(()=>{y=1000;scroll()});assert.ok(players.every(p=>!p.playing))
 await renderer.act(()=>{y=0;scroll()});assert.ok(players.every(p=>!p.playing))
 await renderer.act(()=>{(play()[0].props.onPress as ()=>void)()});assert.ok(players.some(p=>p.playing))
 await renderer.act(()=>events.get('change')?.forEach(fn=>fn('background')));assert.ok(players.every(p=>!p.playing&&p.released))
 await renderer.act(()=>events.get('change')?.forEach(fn=>fn('active')));assert.equal(players.filter(p=>!p.released).length,2);assert.ok(players.every(p=>!p.playing))
 await renderer.act(()=>view.unmount());assert.ok(players.every(p=>p.released));assert.equal(unsafeCalls,0)
})
