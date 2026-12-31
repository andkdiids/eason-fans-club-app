import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useAudioPlayer } from 'expo-audio'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated'
import { useAuth } from '@/src/auth/AuthProvider'
import { useReduceMotion } from '@/src/lib/use-reduce-motion'
import { useAppTheme } from '@/src/theme'
import type { EasMusicSong } from '@/src/api/easmusic'
import { useEasMusicPlayer } from './EasMusicPlayer'
import { MusicArtwork } from './MusicArtwork'
import { isCassetteDrop } from './cassette-drop'
import { visibleCassetteSongs } from './cassette'
import { PlaybackQueueSheet } from './PlaybackQueueSheet'

const clickSource=require('../../../assets/audio/cassette-click.wav')
function Reel({playing=false,small=false}:{playing?:boolean;small?:boolean}){
 const reduced=useReduceMotion(),rotation=useSharedValue(0)
 useEffect(()=>{cancelAnimation(rotation);if(playing&&!reduced)rotation.set(withRepeat(withTiming(rotation.get()+360,{duration:1750,easing:Easing.linear}),-1,false));return()=>cancelAnimation(rotation)},[playing,reduced,rotation])
 const spin=useAnimatedStyle(()=>({transform:[{rotate:rotation.get()+'deg'}]}))
 return <Animated.View style={[styles.reel,small&&styles.reelSmall,spin]}><View style={[styles.hub,small&&styles.hubSmall]}/>{[0,60,120,180,240,300].map(angle=><View key={angle} style={[styles.spoke,small&&styles.spokeSmall,{transform:[{rotate:angle+'deg'},{translateY:small?-6:-8}]}]}/>)}</Animated.View>
}
function Tape({song,playing=false,small=false}:{song:EasMusicSong;playing?:boolean;small?:boolean}){
 return <View style={[styles.tape,small&&styles.tapeSmall]}><View style={[styles.label,small&&styles.labelSmall]}><MusicArtwork uri={song.coverUrl} label={song.title} style={[styles.art,small&&styles.artSmall]}/><View style={styles.labelText}><Text numberOfLines={small?2:1} style={[styles.tapeTitle,small&&styles.tapeTitleSmall]}>{song.title}</Text><Text numberOfLines={1} style={[styles.tapeArtist,small&&styles.tapeArtistSmall]}>{song.artist}</Text></View>{small?null:<Text style={styles.side}>A</Text>}</View><View style={[styles.tapeWindow,small&&styles.tapeWindowSmall]}><Reel playing={playing} small={small}/><View style={[styles.tapeLine,small&&styles.tapeLineSmall]}/><Reel playing={playing} small={small}/></View><View style={[styles.tapeBase,small&&styles.tapeBaseSmall]}><View style={[styles.screw,small&&styles.screwSmall]}/><View style={[styles.slit,small&&styles.slitSmall]}/><View style={[styles.screw,small&&styles.screwSmall]}/></View></View>
}
function DraggableTape({song,onInsert,onDrop,onBegin,onEnd,ghostX,ghostY,originX,originY}:{song:EasMusicSong;onInsert:(song:EasMusicSong)=>void;onDrop:(song:EasMusicSong,x:number,y:number)=>void;onBegin:(song:EasMusicSong,x:number,y:number)=>void;onEnd:()=>void;ghostX:SharedValue<number>;ghostY:SharedValue<number>;originX:SharedValue<number>;originY:SharedValue<number>}){
 const lifting=useSharedValue(0)
 const suppressTap=useRef(false),tapTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
 const begin=(x:number,y:number)=>{if(tapTimer.current)clearTimeout(tapTimer.current);suppressTap.current=true;onBegin(song,x,y)}
 const finish=()=>{suppressTap.current=true;tapTimer.current=setTimeout(()=>{suppressTap.current=false},220);onEnd()}
 // These callbacks are registered with the native gesture; refs are only read on gesture events, never during render.
 // eslint-disable-next-line react-hooks/refs
 const drag=Gesture.Pan().activateAfterLongPress(160).onStart(event=>{lifting.set(1);runOnJS(begin)(event.absoluteX,event.absoluteY)}).onUpdate(event=>{ghostX.set(event.absoluteX-originX.get()-72);ghostY.set(event.absoluteY-originY.get()-45)}).onEnd((event,success)=>{if(success)runOnJS(onDrop)(song,event.absoluteX,event.absoluteY)}).onFinalize(()=>{if(lifting.get()){lifting.set(0);runOnJS(finish)()}})
 useEffect(()=>()=>{if(tapTimer.current)clearTimeout(tapTimer.current)},[])
 const moving=useAnimatedStyle(()=>({opacity:lifting.get()?0.4:1}))
 return <GestureDetector gesture={drag}><Animated.View style={[styles.shelfItem,moving]}><Pressable accessibilityRole="button" accessibilityLabel={'放入磁带 '+song.title} onPress={()=>{if(!suppressTap.current)onInsert(song)}} style={({pressed})=>({opacity:pressed?0.82:1})}><Tape song={song} small/></Pressable></Animated.View></GestureDetector>
}
export function CassetteDeck({songs,onDragging,onRefresh}:{songs:EasMusicSong[];onDragging:(value:boolean)=>void;onRefresh:()=>void}){
 const player=useEasMusicPlayer(),{colors}=useAppTheme(),{sessionGeneration}=useAuth(),click=useAudioPlayer(clickSource)
 const slot=useRef<View>(null),root=useRef<View>(null),serial=useRef(0),owner=useRef(sessionGeneration),alive=useRef(true)
 const ghostX=useSharedValue(0),ghostY=useSharedValue(0),originX=useSharedValue(0),originY=useSharedValue(0)
 const [ghost,setGhost]=useState<EasMusicSong|null>(null),dragTicket=useRef(0)
 const invalidatePendingIntents=useCallback(()=>{serial.current++;dragTicket.current++},[])
 const play=player.play
 const [pending,setPending]=useState<EasMusicSong|null>(null),[dragging,setDragging]=useState(false),[queueOpen,setQueueOpen]=useState(false)
 useEffect(()=>{alive.current=true;owner.current=sessionGeneration;serial.current++;setPending(null);setQueueOpen(false);setGhost(null);setDragging(false);onDragging(false);return()=>{alive.current=false;invalidatePendingIntents()}},[sessionGeneration,onDragging,invalidatePendingIntents])
 const setDrag=useCallback((active:boolean)=>{setDragging(active);onDragging(active)},[onDragging])
 const begin=useCallback((song:EasMusicSong,x:number,y:number)=>{const ticket=++dragTicket.current;setDrag(true);root.current?.measureInWindow((rx,ry)=>{if(!alive.current||ticket!==dragTicket.current)return;originX.set(rx);originY.set(ry);ghostX.set(x-rx-72);ghostY.set(y-ry-45);setGhost(song)})},[setDrag,ghostX,ghostY,originX,originY])
 const endDrag=useCallback(()=>{dragTicket.current++;setGhost(null);setDrag(false)},[setDrag])
 const ghostStyle=useAnimatedStyle(()=>({transform:[{translateX:ghostX.get()},{translateY:ghostY.get()}]}))
 const insert=useCallback(async(song:EasMusicSong)=>{
  const request=++serial.current,generation=owner.current;setPending(song)
  try{await click.seekTo(0);if(alive.current&&serial.current===request&&owner.current===generation){click.play()}}catch{/* the mechanical cue may be unavailable */}
  await new Promise(resolve=>setTimeout(resolve,115))
  if(!alive.current||serial.current!==request||owner.current!==generation)return
  try{await play(song,songs)}finally{if(alive.current&&serial.current===request&&owner.current===generation)setPending(null)}
 },[click,play,songs])
 const drop=useCallback((song:EasMusicSong,x:number,y:number)=>{const intent=serial.current,generation=owner.current;slot.current?.measureInWindow((sx,sy,w,h)=>{if(alive.current&&intent===serial.current&&generation===owner.current&&isCassetteDrop({x:sx,y:sy,width:w,height:h},x,y))void insert(song)})},[insert])
 const loaded=pending||player.current
 const running=!pending&&player.isPlaying
 return <View ref={root} collapsable={false} style={styles.root}>
  <View style={[styles.deck,{borderColor:dragging?'#d5b889':'#676b67'}]} ref={slot} collapsable={false} testID="easmusic-cassette-slot">
   <View style={styles.deckHeader}><Text style={styles.brand}>EasMUSIC</Text><Text style={styles.deckMark}>STEREO · CASSETTE</Text><View style={[styles.led,{backgroundColor:running?'#8cc891':'#4b554e'}]}/></View>
   <View style={[styles.slot,dragging&&styles.slotActive]}>
    {loaded?<Tape song={loaded} playing={running}/>:<View style={styles.emptySlot}><Reel/><Text style={styles.emptyText}>{dragging?'放入磁带':'拖入磁带'}</Text><Reel/></View>}
   </View>
   <View style={styles.controls}><Pressable accessibilityRole="button" accessibilityLabel="上一首" disabled={!player.current} onPress={()=>void player.previous()} style={styles.key}><Text style={styles.keyText}>|◀</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={running?'暂停':'播放'} disabled={!player.current||!!pending} onPress={player.toggle} style={[styles.key,styles.mainKey]}><Text style={styles.keyText}>{pending?'…':running?'Ⅱ':'▶'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="下一首" disabled={!player.current} onPress={()=>void player.next()} style={styles.key}><Text style={styles.keyText}>▶|</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="取出磁带" onPress={()=>{serial.current++;setPending(null);player.stop()}} style={styles.key}><Text style={styles.keyText}>⏏</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="播放列表" onPress={()=>setQueueOpen(true)} style={styles.key}><Text style={styles.keyText}>≡</Text></Pressable></View>
  </View>
  <View style={styles.heading}><View><Text style={[styles.headingText,{color:colors.text}]}>磁带架</Text><Text style={[styles.hint,{color:colors.textMuted}]}>拖入录音机，也可以轻触播放</Text></View><Pressable accessibilityRole="button" onPress={onRefresh} style={styles.refresh}><Text style={{color:colors.accent,fontWeight:'600'}}>换一批</Text></Pressable></View>
  <View style={styles.shelf} testID="easmusic-cassette-row">{visibleCassetteSongs(songs).map(song=><DraggableTape key={song.id} song={song} onInsert={insert} onDrop={drop} onBegin={begin} onEnd={endDrag} ghostX={ghostX} ghostY={ghostY} originX={originX} originY={originY}/>)}</View>
  {!songs.length?<Text style={{color:colors.textMuted,fontSize:13}}>暂无可试听磁带</Text>:null}
  {ghost?<Animated.View pointerEvents="none" style={[styles.ghost,ghostStyle]}><Tape song={ghost} small/></Animated.View>:null}
  <PlaybackQueueSheet visible={queueOpen} onClose={()=>setQueueOpen(false)} player={player}/>
 </View>
}
const styles=StyleSheet.create({root:{gap:10,overflow:'visible',zIndex:2},ghost:{position:'absolute',left:0,top:0,zIndex:1000,elevation:14,width:144},deck:{backgroundColor:'#262a29',borderRadius:13,borderWidth:1,padding:12,gap:10},deckHeader:{flexDirection:'row',alignItems:'center',gap:8},brand:{fontSize:17,fontWeight:'900',color:'#e5d7bc',fontStyle:'italic',flex:1},deckMark:{color:'#aaaea7',fontSize:9,letterSpacing:1.1},led:{width:7,height:7,borderRadius:4},slot:{backgroundColor:'#131716',borderColor:'#565c53',borderWidth:1,borderRadius:8,padding:10,height:154,justifyContent:'center'},slotActive:{borderColor:'#e5c89a',borderWidth:2},emptySlot:{minHeight:128,flexDirection:'row',alignItems:'center',justifyContent:'space-evenly'},emptyText:{color:'#b3b8ab',fontWeight:'600',fontSize:13},tape:{borderWidth:1,borderColor:'#b6af9d',borderRadius:8,backgroundColor:'#bcb49f',width:'100%',maxWidth:330,alignSelf:'center',overflow:'hidden',padding:7,gap:5},tapeSmall:{width:'100%',borderRadius:5,padding:3,gap:2},label:{flexDirection:'row',alignItems:'center',backgroundColor:'#e0d5bc',borderRadius:3,padding:4,gap:5},labelSmall:{height:46,padding:4,gap:4,alignItems:'center'},art:{width:34,height:34,borderRadius:2},artSmall:{width:28,height:28,borderRadius:2},labelText:{flex:1,minWidth:0},tapeTitle:{fontSize:12,fontWeight:'800',color:'#242520'},tapeTitleSmall:{fontSize:11,lineHeight:12,minHeight:24},tapeArtistSmall:{fontSize:9,lineHeight:10},tapeArtist:{fontSize:10,color:'#54574d',marginTop:1},side:{fontSize:11,color:'#242520',fontWeight:'900'},tapeWindow:{height:36,borderRadius:5,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:10,backgroundColor:'#222623',borderWidth:1,borderColor:'#999487'},reel:{height:29,width:29,borderRadius:15,borderWidth:2,borderColor:'#b3baaf',backgroundColor:'#51594f',justifyContent:'center',alignItems:'center'},reelSmall:{width:20,height:20,borderRadius:10,borderWidth:1},hubSmall:{width:7,height:7,borderRadius:4,borderWidth:1},spokeSmall:{height:3,width:1},hub:{height:10,width:10,borderRadius:6,borderWidth:2,borderColor:'#ced0c3',backgroundColor:'#282d28'},spoke:{position:'absolute',height:4,width:2,borderRadius:1,backgroundColor:'#d4d9ce'},tapeWindowSmall:{height:28,paddingHorizontal:7,borderRadius:3},tapeLineSmall:{width:19,height:5},tapeLine:{width:28,height:8,backgroundColor:'#806e58',borderRadius:3,borderWidth:1,borderColor:'#474034'},tapeBase:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:5},screw:{width:5,height:5,borderRadius:3,backgroundColor:'#73766a'},slit:{width:40,height:5,borderRadius:2,backgroundColor:'#7f8175'},tapeBaseSmall:{paddingHorizontal:2},screwSmall:{width:3,height:3},slitSmall:{width:30,height:3},controls:{flexDirection:'row',gap:6},key:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:4,backgroundColor:'#414542',borderWidth:1,borderColor:'#6c716b'},mainKey:{backgroundColor:'#ad936f',borderColor:'#c0a780'},keyText:{color:'#f5eee1',fontWeight:'800',fontSize:16},heading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},headingText:{fontSize:16,fontWeight:'800'},hint:{fontSize:11,marginTop:2},refresh:{minHeight:44,paddingHorizontal:6,justifyContent:'center'},shelf:{flexDirection:'row',columnGap:8,justifyContent:'center',paddingVertical:3,overflow:'visible'},shelfItem:{flex:1,minWidth:0,maxWidth:220,overflow:'visible'}})
