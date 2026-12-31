import { Modal, Pressable, StyleSheet, Text, View, FlatList } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAppTheme } from '@/src/theme'
import { MusicArtwork } from './MusicArtwork'
import type { PlayerState } from './EasMusicPlayer'
export function PlaybackQueueSheet({visible,onClose,player}:{visible:boolean;onClose:()=>void;player:PlayerState}) {
 const {colors}=useAppTheme()
 const insets=useSafeAreaInsets()
 return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
  <Pressable accessibilityRole="button" accessibilityLabel="关闭播放列表" onPress={onClose} style={[styles.scrim,{backgroundColor:colors.modalScrim}]}>
   <Pressable onPress={e=>e.stopPropagation()} style={[styles.sheet,{backgroundColor:colors.surface,borderColor:colors.border,paddingBottom:Math.max(insets.bottom,12)}]}>
    <View style={styles.titleRow}><View><Text style={[styles.title,{color:colors.text}]}>播放列表</Text><Text style={{color:colors.textMuted,fontSize:12,marginTop:2}}>{player.queue.length} 首</Text></View><Pressable accessibilityRole="button" accessibilityLabel="关闭" onPress={onClose} style={styles.close}><Text style={{color:colors.text,fontSize:23}}>×</Text></Pressable></View>
    <FlatList data={player.queue} keyExtractor={(item,index)=>item.id+'-'+index} style={styles.list} keyboardShouldPersistTaps="handled" ListEmptyComponent={<Text style={[styles.empty,{color:colors.textMuted}]}>尚未添加歌曲</Text>} renderItem={({item,index})=>{
      const active=player.index===index
      return <Pressable accessibilityRole="button" accessibilityLabel={'播放 '+item.title} accessibilityState={{selected:active}} onPress={()=>{void player.selectQueueItem(index)}} style={[styles.row,{borderBottomColor:colors.border,backgroundColor:active?colors.surfaceMuted:colors.surface}]}>
        <Text style={[styles.number,{color:active?colors.accent:colors.textMuted}]}>{active?(player.isPlaying?'▶':'Ⅱ'):String(index+1).padStart(2,'0')}</Text>
        <MusicArtwork uri={item.coverUrl} label={item.title} style={styles.cover} /><View style={styles.copy}><Text numberOfLines={1} style={[styles.name,{color:active?colors.accent:colors.text}]}>{item.title}</Text><Text numberOfLines={1} style={{color:colors.textMuted,fontSize:12}}>{item.artist}</Text></View>
        {active?<Text style={{color:colors.accent,fontSize:11}}>当前</Text>:null}
      </Pressable>
    }} />
   </Pressable>
  </Pressable>
 </Modal>
}
const styles=StyleSheet.create({scrim:{flex:1,justifyContent:'flex-end'},sheet:{maxHeight:'74%',borderTopWidth:StyleSheet.hairlineWidth,borderTopLeftRadius:20,borderTopRightRadius:20,paddingHorizontal:16,paddingTop:16},titleRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingBottom:10},title:{fontSize:20,fontWeight:'800'},close:{width:44,height:44,justifyContent:'center',alignItems:'center'},list:{flexGrow:0},row:{minHeight:60,paddingHorizontal:8,borderBottomWidth:StyleSheet.hairlineWidth,flexDirection:'row',alignItems:'center',gap:10},number:{width:23,textAlign:'center',fontVariant:['tabular-nums'],fontSize:12},cover:{width:38,height:38,borderRadius:5},copy:{flex:1,minWidth:0,gap:3},name:{fontSize:14,fontWeight:'700'},empty:{padding:26,textAlign:'center'}})
