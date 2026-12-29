import { Canvas, Picture, useImage } from '@shopify/react-native-skia'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PanResponder, StyleSheet, View, type LayoutChangeEvent, type PanResponderGestureState, type GestureResponderEvent } from 'react-native'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { Paths } from 'expo-file-system'
import { useBeethovenSession } from './session'
import { ownedStudioReferenceUri } from './core/studio-ownership'
import { buildPatternPicture, buildViewportPicture, patternCellSize } from './core/renderer'
import { getCellIndex } from './core/canvas-coordinates'
import type { BeadProjectData } from './core/types'

export type EditorTool = 'brush' | 'eraser' | 'fill' | 'pan'

type Point = { x: number; y: number }
type PinchStart = { distance: number; center: Point; zoom: number; pan: Point }



function touchPoints(event: GestureResponderEvent) {
  return event.nativeEvent.touches.map((touch) => ({ x: touch.pageX, y: touch.pageY }))
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function center(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function GridCanvas({ data, tool, onStrokeStart, onCell, onStrokeEnd }: {
  data: BeadProjectData
  tool: EditorTool
  onStrokeStart: () => void
  onCell: (index: number, tool: 'brush' | 'eraser' | 'fill') => void
  onStrokeEnd: (cancelled: boolean) => void
}) {
  const {ownerId}=useBeethovenSession()
  const pattern = data.pattern
  const reference = data.layers.layers.find((layer) => layer.kind === 'reference-image')
  const referenceUri = reference?.imageUrl ? (ownedStudioReferenceUri(reference.imageUrl,Paths.document.uri,ownerId)?reference.imageUrl:resolveMediaUrl(reference.imageUrl)) : null
  const referenceImage = useImage(referenceUri)
  const [layout, setLayout] = useState({ width: 0, height: 0 })
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const zoomRef = useRef(zoom)
  const panRef = useRef(pan)
  const layoutRef = useRef(layout)
  const propsRef = useRef({ tool, onStrokeStart, onCell, onStrokeEnd })
  const interaction = useRef<{
    mode: 'idle' | 'draw' | 'fill' | 'pan' | 'pinch'
    last: Point
    pinch: PinchStart | null
  }>({ mode: 'idle', last: { x: 0, y: 0 }, pinch: null })

  useEffect(() => { zoomRef.current = zoom }, [zoom])
  useEffect(() => { panRef.current = pan }, [pan])
  useEffect(() => { layoutRef.current = layout }, [layout])
  useEffect(() => { propsRef.current = { tool, onStrokeStart, onCell, onStrokeEnd } }, [tool, onStrokeStart, onCell, onStrokeEnd])

  const patternPicture = useMemo(
    () => buildPatternPicture(pattern, reference ? { image: referenceImage, layer: reference } : null, true),
    [pattern, reference, referenceImage],
  )
  const viewport = useMemo(() => layout.width > 0 && layout.height > 0
    ? buildViewportPicture(patternPicture, layout.width, layout.height, zoom, pan.x, pan.y, pattern.width, pattern.height)
    : null, [patternPicture, layout.height, layout.width, pan.x, pan.y, pattern.height, pattern.width, zoom])

  useEffect(() => () => patternPicture.dispose(), [patternPicture])
  useEffect(() => () => viewport?.picture.dispose(), [viewport?.picture])

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    setLayout({ width, height })
    layoutRef.current = { width, height }
    setPan({ x: 0, y: 0 })
    panRef.current = { x: 0, y: 0 }
  }

  const pointIndexFromLocal = (x: number, y: number) => {
    const currentLayout = layoutRef.current
    if (!currentLayout.width || !currentLayout.height) return -1
    const cellSize = patternCellSize(pattern.width, pattern.height)
    const currentScale = Math.min(
      currentLayout.width / (pattern.width * cellSize),
      currentLayout.height / (pattern.height * cellSize),
    ) * zoomRef.current
    const offsetX = (currentLayout.width - pattern.width * cellSize * currentScale) / 2 + panRef.current.x
    const offsetY = (currentLayout.height - pattern.height * cellSize * currentScale) / 2 + panRef.current.y
    return getCellIndex(x, y, offsetX, offsetY, currentScale, pattern.width, pattern.height, cellSize)
  }

  const pointIndex = (event: GestureResponderEvent) => pointIndexFromLocal(event.nativeEvent.locationX, event.nativeEvent.locationY)

  // Native responder callbacks read these refs after touch events, outside render.
  // eslint-disable-next-line react-hooks/refs
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => {
      const points = touchPoints(event)
      const props = propsRef.current
      if (points.length >= 2) {
        const initialCenter = center(points[0], points[1])
        interaction.current = { mode: 'pinch', last: initialCenter, pinch: { distance: distance(points[0], points[1]), center: initialCenter, zoom: zoomRef.current, pan: panRef.current } }
        return
      }
      const p = { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY }
      if (props.tool === 'pan') {
        interaction.current = { mode: 'pan', last: p, pinch: null }
      } else if (props.tool === 'fill') {
        interaction.current = { mode: 'fill', last: p, pinch: null }
      } else {
        interaction.current = { mode: 'draw', last: p, pinch: null }
        props.onStrokeStart()
        const index = pointIndex(event)
        if (index >= 0) props.onCell(index, props.tool)
      }
    },
    onPanResponderMove: (event, _gesture: PanResponderGestureState) => {
      const points = touchPoints(event)
      const active = interaction.current
      if (points.length >= 2) {
        if (active.mode === 'draw') propsRef.current.onStrokeEnd(true)
        if (active.mode !== 'pinch' || !active.pinch) {
          const initialCenter = center(points[0], points[1])
          interaction.current = { mode: 'pinch', last: initialCenter, pinch: { distance: distance(points[0], points[1]), center: initialCenter, zoom: zoomRef.current, pan: panRef.current } }
          return
        }
        const initial = active.pinch
        const nextZoom = clamp(initial.zoom * distance(points[0], points[1]) / Math.max(1, initial.distance), 0.5, 3)
        const nextCenter = center(points[0], points[1])
        const nextPan = { x: initial.pan.x + nextCenter.x - initial.center.x, y: initial.pan.y + nextCenter.y - initial.center.y }
        zoomRef.current = nextZoom
        panRef.current = nextPan
        setZoom(nextZoom)
        setPan(nextPan)
        return
      }
      if (active.mode === 'draw') {
        const p = { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY }
        const currentLayout = layoutRef.current
        const cellSize = patternCellSize(pattern.width, pattern.height)
        const viewScale = currentLayout.width > 0 && currentLayout.height > 0
          ? Math.min(currentLayout.width / (pattern.width * cellSize), currentLayout.height / (pattern.height * cellSize)) * zoomRef.current
          : 1
        const stepSize = Math.max(1, cellSize * viewScale * 0.5)
        const steps = Math.min(256, Math.max(1, Math.ceil(distance(p, active.last) / stepSize)))
        for (let step = 1; step <= steps; step += 1) {
          const ratio = step / steps
          const x = active.last.x + (p.x - active.last.x) * ratio
          const y = active.last.y + (p.y - active.last.y) * ratio
          const index = pointIndexFromLocal(x, y)
          if (index >= 0) propsRef.current.onCell(index, propsRef.current.tool === 'eraser' ? 'eraser' : 'brush')
        }
        interaction.current.last = p
      } else if (active.mode === 'fill') {
        const p = { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY }
        if (distance(p, active.last) > 10) interaction.current.mode = 'pan'
      } else if (active.mode === 'pan') {
        const p = { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY }
        const nextPan = { x: panRef.current.x + p.x - active.last.x, y: panRef.current.y + p.y - active.last.y }
        interaction.current.last = p
        panRef.current = nextPan
        setPan(nextPan)
      }
    },
    onPanResponderRelease: (event) => {
      const active = interaction.current
      if (active.mode === 'fill') {
        const index = pointIndex(event)
        if (index >= 0) propsRef.current.onCell(index, 'fill')
      } else if (active.mode === 'draw') {
        propsRef.current.onStrokeEnd(false)
      }
      interaction.current = { mode: 'idle', last: { x: 0, y: 0 }, pinch: null }
    },
    onPanResponderTerminate: () => {
      if (interaction.current.mode === 'draw') propsRef.current.onStrokeEnd(true)
      interaction.current = { mode: 'idle', last: { x: 0, y: 0 }, pinch: null }
    },
    onPanResponderTerminationRequest: () => false,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [pattern.height, pattern.width])

  return (
    <View onLayout={onLayout} style={styles.viewport} accessibilityLabel="拼豆图纸画布">
      {viewport ? <Canvas style={StyleSheet.absoluteFill}><Picture picture={viewport.picture} /></Canvas> : null}
      <View style={StyleSheet.absoluteFill} {...responder.panHandlers} />
    </View>
  )
}

const styles = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden', backgroundColor: '#FFFFFF' },
})
