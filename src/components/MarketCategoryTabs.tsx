import { useRouter } from 'expo-router'
import { useCallback, useRef } from 'react'
import { HorizontalTabSwipe } from '@/src/components/HorizontalTabSwipe'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'

type MarketCategory = 'stickers' | 'avatar-frames'
const categories: readonly { id: MarketCategory; title: string }[] = [
  { id: 'stickers', title: '表情包' },
  { id: 'avatar-frames', title: '头像框' },
]

/** Both existing native stores are real catalog screens. Replace only the
 * selected market category so Back always returns to the original entry. */
export function useMarketCategoryChange(selected: MarketCategory, enabled = true) {
  const router = useRouter()
  const switching = useRef(false)
  return useCallback((index: number) => {
    const category = categories[index]
    if (!enabled || !category || category.id === selected || switching.current) return
    switching.current = true
    if(category.id==='stickers')router.replace('/stickers')
    else router.replace({pathname:'/avatar-frames',params:{market:'1'}})
  }, [enabled, router, selected])
}

export function MarketCategoryTabs({selected, enabled = true, onChange}:{
  selected:MarketCategory; enabled?:boolean; onChange:(index:number)=>void
}) {
  const {colors}=useAppTheme()
  const index = selected === 'stickers' ? 0 : 1
  return <HorizontalTabSwipe index={index} count={categories.length} onChange={onChange} enabled={enabled}>
    <View style={[styles.tabs,{borderBottomColor:colors.border,backgroundColor:colors.surface}]}>
      {categories.map((category, target)=><Pressable key={category.id} accessibilityRole="tab" accessibilityState={{selected:selected===category.id, disabled:!enabled}}
        disabled={!enabled} testID={'market-category-'+category.id} onPress={()=>onChange(target)}
        style={[styles.tab,{borderBottomColor:selected===category.id?colors.accent:'transparent'}]}>
        <Text style={{fontSize:14,fontWeight:'700',color:selected===category.id?colors.accent:colors.textMuted}}>{category.title}</Text>
      </Pressable>)}
    </View>
  </HorizontalTabSwipe>
}
const styles=StyleSheet.create({
  tabs:{flexDirection:'row',borderBottomWidth:StyleSheet.hairlineWidth},
  tab:{flex:1,minHeight:44,borderBottomWidth:2,alignItems:'center',justifyContent:'center'},
})
