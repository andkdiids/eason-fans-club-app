import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import { Screen } from '@/src/components/Screen'
import { MarketCategoryTabs } from '@/src/components/MarketCategoryTabs'
import { StickerMarketPanel } from '@/src/components/StickerMarketPanel'
import { AvatarFramesAccount } from '@/src/components/AvatarFramesAccount'

type User = { id: string; uid: number; avatarUrl: string | null; nickname: string }
export function MarketStore({initialIndex=0}:{initialIndex?:0|1}) {
  const {user,status,sessionGeneration}=useAuth(),{colors}=useAppTheme(),router=useRouter()
  if(status!=='authenticated'||!user)return <Screen edges={['top']}><View style={styles.center}><Text style={[styles.title,{color:colors.text}]}>跳蚤市场</Text>{status==='unauthenticated'?<><Text style={{color:colors.textMuted}}>登录后查看并收藏商品</Text><Pressable accessibilityRole="button" onPress={()=>router.push('/(auth)/login')} style={styles.action}><Text style={{color:colors.accent}}>去登录</Text></Pressable></>:<ActivityIndicator color={colors.accent}/>}</View></Screen>
  return <MarketPager key={`${user.id}:${sessionGeneration}`} user={user} initialIndex={initialIndex}/>
}

export function MarketPager({user,initialIndex}:{user:User;initialIndex:0|1}) {
  const {colors}=useAppTheme(),router=useRouter(),dimensions=useWindowDimensions()
  const [width,setWidth]=useState(dimensions.width),[index,setIndex]=useState<0|1>(initialIndex)
  const [stickersBusy,setStickersBusy]=useState(false),[framesBusy,setFramesBusy]=useState(false)
  const busy=stickersBusy||framesBusy,pager=useRef<ScrollView>(null),indexRef=useRef<0|1>(initialIndex)
  useEffect(()=>{pager.current?.scrollTo({x:indexRef.current*width,y:0,animated:false})},[width])
  const select=useCallback((next:number)=>{if(busy||(next!==0&&next!==1))return;indexRef.current=next;setIndex(next);pager.current?.scrollTo({x:next*width,y:0,animated:true})},[busy,width])
  const settle=useCallback((x:number)=>{if(!width||busy)return;const next=x<width/2?0:1;indexRef.current=next;setIndex(next)},[width,busy])
  return <Screen edges={['top']}>
    <View style={[styles.header,{borderBottomColor:colors.border}]}>
      <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={()=>router.back()} style={styles.action}><Text style={{color:colors.accent}}>‹ 返回</Text></Pressable>
      <Text style={[styles.title,{color:colors.text}]}>跳蚤市场</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={()=>router.push(index===0?'/stickers/library':'/avatar-frames')} style={styles.action}><Text style={{color:colors.accent}}>{index===0?'我的表情':'我的头像框'}</Text></Pressable>
    </View>
    <MarketCategoryTabs selected={index===0?'stickers':'avatar-frames'} enabled={!busy} onChange={select}/>
    <View style={styles.viewport} onLayout={event=>{const next=event.nativeEvent.layout.width;if(next>0)setWidth(next)}}>
      <ScrollView ref={pager} horizontal pagingEnabled scrollEnabled={!busy} directionalLockEnabled bounces={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.viewport} contentContainerStyle={{alignItems:'stretch'}} contentOffset={{x:initialIndex*width,y:0}} onMomentumScrollEnd={event=>settle(event.nativeEvent.contentOffset.x)} onScrollEndDrag={event=>{const x=event.nativeEvent.contentOffset.x;if(Math.abs(x-Math.round(x/width)*width)<5)settle(x)}} testID="market-pager">
        <View style={{width,flexShrink:0,alignSelf:'stretch'}} importantForAccessibility={index===0?'auto':'no-hide-descendants'} accessibilityElementsHidden={index!==0}>
          <StickerMarketPanel onBusyChange={setStickersBusy}/>
        </View>
        <View style={{width,flexShrink:0,alignSelf:'stretch'}} importantForAccessibility={index===1?'auto':'no-hide-descendants'} accessibilityElementsHidden={index!==1}>
          <AvatarFramesAccount user={user} marketOnly embedded onBusyChange={setFramesBusy}/>
        </View>
      </ScrollView>
    </View>
  </Screen>
}
const styles=StyleSheet.create({viewport:{flex:1},header:{minHeight:52,borderBottomWidth:StyleSheet.hairlineWidth,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:12},title:{fontSize:17,fontWeight:'700'},action:{width:84,minHeight:44,justifyContent:'center',alignItems:'center'},center:{flex:1,alignItems:'center',justifyContent:'center',gap:12}})
