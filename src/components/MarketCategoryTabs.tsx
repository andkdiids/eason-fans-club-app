import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'

type MarketCategory = 'stickers' | 'avatar-frames'
const categories: readonly { id: MarketCategory; title: string }[] = [
  { id: 'stickers', title: '表情包' },
  { id: 'avatar-frames', title: '头像框' },
]

/** Both existing native stores are real catalog screens. Replace only the
 * selected market category so Back always returns to the original entry. */
export function MarketCategoryTabs({selected}:{selected:MarketCategory}) {
  const router=useRouter(),{colors}=useAppTheme()
  return <View style={[styles.tabs,{borderBottomColor:colors.border,backgroundColor:colors.surface}]}>
    {categories.map(category=><Pressable key={category.id} accessibilityRole="tab" accessibilityState={{selected:selected===category.id}}
      testID={'market-category-'+category.id} onPress={()=>{
      if(category.id===selected)return
      if(category.id==='stickers')router.replace('/stickers')
      else router.replace({pathname:'/avatar-frames',params:{market:'1'}})
    }} style={[styles.tab,{borderBottomColor:selected===category.id?colors.accent:'transparent'}]}>
      <Text style={{fontSize:14,fontWeight:'700',color:selected===category.id?colors.accent:colors.textMuted}}>{category.title}</Text>
    </Pressable>)}
  </View>
}
const styles=StyleSheet.create({
  tabs:{flexDirection:'row',borderBottomWidth:StyleSheet.hairlineWidth},
  tab:{flex:1,minHeight:44,borderBottomWidth:2,alignItems:'center',justifyContent:'center'},
})
