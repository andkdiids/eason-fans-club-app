import { useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, Image, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, StyleSheet, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import type { HomeHeroSlide } from '@/src/lib/home-hero'
import { cacheHeroMedia, discardHeroMedia, getCachedHeroMedia, retainHeroMedia } from '@/src/lib/home-hero-media-cache'

const WEB_HERO_AUTOPLAY_MS = 6000

function HeroMediaImage({ source, accessibilityLabel, width, index, onLoad, onError }: { source:string;accessibilityLabel:string;width:number;index:number;onLoad:(url:string)=>void;onError:(url:string)=>void }) {
  const [localUri,setLocalUri]=useState(()=>getCachedHeroMedia(source))
  useEffect(()=>retainHeroMedia(source),[source])
  return <Image source={{ uri: localUri || source, cache: 'force-cache' }} resizeMode="cover" accessibilityLabel={accessibilityLabel}
    onLoad={()=>{onLoad(source);if(!localUri)void cacheHeroMedia(source)}}
    onError={()=>{if(localUri){discardHeroMedia(source);setLocalUri(null)}else onError(source)}}
    style={{ width: width || '100%', height: '100%' }} testID={`home-brand-banner-slide-${index}`}/>
}

export function HomeHeroCarousel({
  slides,
  fallbackSource,
  onImageLoad,
  onImageError,
}: {
  slides: readonly HomeHeroSlide[]
  fallbackSource: number
  onImageLoad: (imageUrl: string) => void
  onImageError: (imageUrl: string) => void
}) {
  const listRef = useRef<FlatList<HomeHeroSlide>>(null)
  const pageRef = useRef(0)
  const userDragging = useRef(false)
  const [page, setPage] = useState(0)
  const [width, setWidth] = useState(0)
  const slidesKey = slides.map((slide) => slide.imageUrl).join('\u0000')

  useEffect(() => {
    pageRef.current = 0
    setPage(0)
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
  }, [slidesKey])

  const measure = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width
    setWidth((current) => Math.abs(current - nextWidth) < 1 ? current : nextWidth)
  }, [])

  const onPageSettled = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return
    const nextPage = Math.max(0, Math.min(slides.length - 1, Math.round(event.nativeEvent.contentOffset.x / width)))
    pageRef.current = nextPage
    setPage(nextPage)
  }, [slides.length, width])

  useFocusEffect(useCallback(() => {
    if (slides.length <= 1 || width <= 0) return
    const timer = setInterval(() => {
      if (userDragging.current || !listRef.current) return
      const nextPage = (pageRef.current + 1) % slides.length
      // Android programmatic scrolling may not emit a momentum-end event.
      pageRef.current = nextPage
      setPage(nextPage)
      listRef.current.scrollToOffset({ offset: width * nextPage, animated: true })
    }, WEB_HERO_AUTOPLAY_MS)
    return () => { clearInterval(timer); userDragging.current = false }
  }, [slides.length, width]))

  return <View onLayout={measure} style={styles.frame} testID="home-brand-banner">
    {slides.length === 0 ? (
      <Image source={fallbackSource} resizeMode="cover" accessibilityLabel="私家E院首页展示图" style={styles.image} testID="home-brand-banner-fallback" />
    ) : (
      <>
        <FlatList
          ref={listRef}
          data={slides as HomeHeroSlide[]}
          extraData={width}
          horizontal
          pagingEnabled
          snapToInterval={width || undefined}
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          bounces={false}
          scrollEnabled={slides.length > 1}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          windowSize={3}
          removeClippedSubviews
          keyExtractor={(item, index) => `${item.imageUrl}:${index}`}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onScrollBeginDrag={() => { userDragging.current = true }}
          onScrollEndDrag={(event) => { userDragging.current = false; onPageSettled(event) }}
          onMomentumScrollEnd={onPageSettled}
          renderItem={({ item, index }) => <HeroMediaImage key={item.imageUrl} source={item.imageUrl} width={width} index={index}
            accessibilityLabel={`私家E院首页展示图，第 ${index + 1} 张，共 ${slides.length} 张`}
            onLoad={onImageLoad} onError={onImageError} />}
          style={styles.list}
          testID="home-brand-banner-pager"
        />
        {slides.length > 1 ? <View pointerEvents="none" style={styles.pagination} testID="home-brand-banner-pagination">
          {slides.map((slide, index) => <View key={`${slide.imageUrl}:${index}`} style={[styles.dot, index === page && styles.activeDot]} />)}
        </View> : null}
      </>
    )}
  </View>
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 9, borderRadius: 12, overflow: 'hidden', backgroundColor: 'transparent' },
  list: { width: '100%', height: '100%' },
  image: { width: '100%', height: '100%' },
  pagination: { position: 'absolute', left: 0, right: 0, bottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.62)' },
  activeDot: { width: 12, backgroundColor: '#FFFFFF' },
})
